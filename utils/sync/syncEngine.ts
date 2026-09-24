// Mobile sync engine: local-first, server-readable rows, per-record LWW.
//
// runSync(userId): pull remote changes since the last cursor, then push the
// local outbox, via the sync_pull / sync_push RPCs.
//
// Sync is Pro-only and needs the user's storage consent: runSync checks
// ./syncAccess before touching the network and does nothing for a Free or
// not-yet-consented account. The server enforces the same rule. Records are plaintext JSON
// in the server's `data` column; RLS keeps a user's rows private.
//
// Two clocks:
//   * server updated_at: stamped on every real server write; only the pull
//     cursor. Never compared across devices.
//   * edited_at: when the record was last edited on some device (skew-
//     corrected). The conflict clock, enforced server-side by sync_push and
//     locally by contract.remoteWins. Locally it lives in the `updated_at`
//     column, which every local writer already stamps with the edit time;
//     remote applies store the row's edited_at there too.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { supabase, setDeviceIdHeader } from '../supabase';
import { getAppId } from '../idGenerator';
import { setClockSkewMs } from '../clockSkew';
import { capture } from '../sentry';
import {
  getOutboxEntries,
  removeOutboxEntries,
  getLinksByIdsIncludingDeleted,
  getCollectionsByIdsIncludingDeleted,
  applyRemoteLinksBatch,
  applyRemoteCollectionsBatch,
  seedOutboxFromLocal,
  seedDefaultCollectionsIfEmpty,
  dedupeLinksByUrl,
  type OutboxEntry,
} from '../db';
import {
  acceptSyncConsent,
  ensureSyncAccess,
  isSyncAllowed,
  isSyncNotAllowedError,
  refreshSyncAccess,
  storeSyncAccess,
} from './syncAccess';
import type { Link, Collection } from '../../interfaces/interfaces';
import {
  SYNC_PAGE,
  advanceCursor,
  backoffMs,
  chunk,
  parseCursor,
  type Cursor,
} from './contract';

const HEARTBEAT_INTERVAL_MS = 10 * 60_000;

const cursorKey = (userId: string, table: Table) => `lv-pullcursor-${userId}-${table}`;
const migratedKey = (userId: string) => `lv-migrated-${userId}`;
const defaultsKey = (userId: string) => `lv-defaults-checked-${userId}`;
// One-time full re-pull for devices that hit the old strict-`>` cursor tie bug
// (rows sharing one updated_at past the first page were skipped forever).
const repullKey = (userId: string) => `lv-cursor-repull-v1-${userId}`;

export type Table = 'links' | 'collections';

interface RemoteRow {
  id: string;
  data: Link | Collection;
  updated_at: string;
  deleted_at: string | null;
  edited_at?: string | null;
}

interface PullResponse {
  links: RemoteRow[];
  collections: RemoteRow[];
  limit: number;
  server_now: string;
}

// ── Observable sync status ──────────────────────────────────────────────────
// 'synced' is the resting "up to date" state; 'idle' means "hasn't run yet";
// 'off' means this account doesn't sync (Free, or Pro without consent).
export type SyncState = 'idle' | 'syncing' | 'synced' | 'error' | 'off';
let syncState: SyncState = 'idle';
const syncStateListeners = new Set<(s: SyncState) => void>();

function setSyncState(next: SyncState): void {
  if (next === syncState) return;
  syncState = next;
  syncStateListeners.forEach((fn) => fn(next));
}

export function getSyncState(): SyncState {
  return syncState;
}

/** Subscribe to sync-state changes. Returns an unsubscribe function. */
export function subscribeSyncState(fn: (s: SyncState) => void): () => void {
  syncStateListeners.add(fn);
  return () => {
    syncStateListeners.delete(fn);
  };
}

// ── Scheduling state ────────────────────────────────────────────────────────
let syncing = false;
let rerunRequested = false;
let consecutiveFailures = 0;
let lastHeartbeatAt = 0;

// Rows this device just pushed come straight back on the next pull (their
// server updated_at is past our cursor). They are already applied from the
// push response, so the pull skips exact echoes instead of re-writing them,
// re-running dedup and sending a heartbeat for nothing.
const recentEchoes = new Set<string>();
const echoKey = (table: Table, r: RemoteRow) => `${table}|${r.id}|${r.edited_at ?? ''}|${r.deleted_at ?? ''}`;
const MAX_ECHOES = 5_000;

/** How long timer-driven retries should wait (0 when healthy). User-driven
 * triggers (foreground, edits, realtime reconnect) ignore this. */
export function getRetryDelayMs(): number {
  return backoffMs(consecutiveFailures);
}

/**
 * Pull-then-push for the given user. A call that arrives while a cycle is in
 * flight is not dropped: it marks a re-run, and the in-flight call runs one
 * more cycle before returning, so an edit made mid-sync goes out right away.
 */
export async function runSync(userId: string): Promise<{ ok: boolean; reason?: string }> {
  if (syncing) {
    rerunRequested = true;
    return { ok: true, reason: 'queued' };
  }
  syncing = true;
  // Cleared here, not per iteration: a call that arrives while the access
  // check below is in flight still gets its own cycle.
  rerunRequested = false;
  let result: { ok: boolean; reason?: string } = { ok: true };
  try {
    // The gate: no pull, push or heartbeat unless this account is Pro and
    // has accepted the storage notice.
    const access = await ensureSyncAccess(userId);
    if (!access?.entitled || !access.consented) {
      rerunRequested = false;
      setSyncState('off');
      return SYNC_OFF;
    }
    setSyncState('syncing');
    for (;;) {
      if (!isSyncAllowed(userId)) {
        result = SYNC_OFF;
        break;
      }
      try {
        await runCycle(userId);
        consecutiveFailures = 0;
        result = { ok: true };
      } catch (e) {
        if (isSyncNotAllowedError(e)) {
          // Pro lapsed or consent was withdrawn on another device.
          await refreshSyncAccess(userId).catch(() => null);
          result = SYNC_OFF;
          break;
        }
        consecutiveFailures++;
        result = { ok: false, reason: (e as Error).message };
        capture(e, { domain: 'sync', extra: { failures: consecutiveFailures } });
        break;
      }
      if (!rerunRequested) break;
      rerunRequested = false;
    }
  } finally {
    syncing = false;
  }
  setSyncState(result === SYNC_OFF ? 'off' : result.ok ? 'synced' : 'error');
  return result;
}

const SYNC_OFF = { ok: false, reason: 'sync-off' } as const;

/**
 * The user accepted the storage notice: record consent, then upload the whole
 * local library (including links saved before upgrading) and pull everything
 * the account already has.
 */
export async function enableSync(userId: string): Promise<{ ok: boolean; reason?: string }> {
  const access = await acceptSyncConsent(userId);
  // Reset before publishing: publishing starts SyncProvider's loop, and its
  // first cycle must already see the reset.
  await resetSyncProgress(userId);
  await storeSyncAccess(access);
  return runSync(userId);
}

/**
 * Forget what this device has sent and seen, so the next sync re-queues every
 * local record and re-pulls from the start. Used whenever sync is (re)enabled:
 * the server copy may have been deleted while sync was off, and LWW makes
 * re-sending unchanged rows a no-op.
 */
export async function resetSyncProgress(userId: string): Promise<void> {
  recentEchoes.clear();
  await AsyncStorage.multiRemove([
    migratedKey(userId),
    cursorKey(userId, 'links'),
    cursorKey(userId, 'collections'),
  ]);
}

async function runCycle(userId: string): Promise<void> {
  setDeviceIdHeader(await getAppId());

  // First sync for this user: queue every pre-existing local record so a
  // library that predates sync gets uploaded.
  if (!(await AsyncStorage.getItem(migratedKey(userId)))) {
    await seedOutboxFromLocal();
    await AsyncStorage.setItem(migratedKey(userId), '1');
  }
  if (!(await AsyncStorage.getItem(repullKey(userId)))) {
    await AsyncStorage.multiRemove([cursorKey(userId, 'links'), cursorKey(userId, 'collections')]);
    await AsyncStorage.setItem(repullKey(userId), '1');
  }

  const pulled = await pull(userId);
  if (pulled.linksApplied) await dedupeLinksByUrl();

  // The account's real state is known only after a complete pull; seed the
  // starter collections then, and only for an account that has none.
  if (!(await AsyncStorage.getItem(defaultsKey(userId)))) {
    await seedDefaultCollectionsIfEmpty();
    await AsyncStorage.setItem(defaultsKey(userId), '1');
  }

  // Re-checked before the upload: consent can be withdrawn mid-cycle.
  if (!isSyncAllowed(userId)) return;
  const pushed = await pushOutbox();

  if (pulled.rows + pushed > 0 || Date.now() - lastHeartbeatAt > HEARTBEAT_INTERVAL_MS) {
    await reportDeviceSynced(userId);
  }
}

/** Resolve the current user from the session and sync (a no-op on Free). */
export async function syncNow(): Promise<{ ok: boolean; reason?: string }> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return { ok: false, reason: 'no-session' };
  return runSync(userId);
}

// ── Pull ────────────────────────────────────────────────────────────────────

async function loadCursor(userId: string, table: Table): Promise<Cursor> {
  return parseCursor(await AsyncStorage.getItem(cursorKey(userId, table)));
}

async function pull(userId: string): Promise<{ rows: number; linksApplied: boolean }> {
  let links = await loadCursor(userId, 'links');
  let collections = await loadCursor(userId, 'collections');
  let rows = 0;
  let linksApplied = false;
  let skewMeasured = false;

  for (;;) {
    const t0 = Date.now();
    const { data, error } = await supabase.rpc('sync_pull', {
      p_cursor: { links, collections },
      p_limit: SYNC_PAGE,
    });
    const t1 = Date.now();
    if (error) throw error;
    const page = data as PullResponse;

    if (!skewMeasured) {
      // server_now is the transaction time, so compare it with the request
      // midpoint: error is bounded by about half the round trip.
      const serverMs = Date.parse(page.server_now);
      if (!isNaN(serverMs)) await setClockSkewMs(serverMs - (t0 + t1) / 2);
      skewMeasured = true;
    }

    // Collections before links: a link may reference a collection that
    // arrives in the same page.
    const freshCols = dropEchoes('collections', page.collections);
    const freshLinks = dropEchoes('links', page.links);
    await applyRows('collections', freshCols);
    if (await applyRows('links', freshLinks)) linksApplied = true;
    rows += freshLinks.length + freshCols.length;

    // The cursor is persisted only after the rows are committed locally, so a
    // crash between the two re-fetches a page instead of skipping one.
    links = advanceCursor(links, page.links);
    collections = advanceCursor(collections, page.collections);
    await AsyncStorage.multiSet([
      [cursorKey(userId, 'links'), JSON.stringify(links)],
      [cursorKey(userId, 'collections'), JSON.stringify(collections)],
    ]);

    if (page.links.length < page.limit && page.collections.length < page.limit) break;
  }
  return { rows, linksApplied };
}

function dropEchoes(table: Table, rows: RemoteRow[]): RemoteRow[] {
  if (recentEchoes.size === 0) return rows;
  return rows.filter((r) => !recentEchoes.delete(echoKey(table, r)));
}

/** Server row → local record. edited_at becomes the local updatedAt (the
 * conflict clock); server columns are authoritative for sync metadata. */
function toRecord(row: RemoteRow): (Link | Collection) | null {
  const record = row.data;
  if (!record || typeof record !== 'object') return null;
  record.updatedAt = row.edited_at ?? row.updated_at;
  record.deletedAt = row.deleted_at ?? undefined;
  return record;
}

/** Applies server rows (LWW-guarded per row). True if any row was written. */
async function applyRows(table: Table, rows: RemoteRow[]): Promise<boolean> {
  const records = rows.map(toRecord).filter((r): r is Link | Collection => r !== null);
  if (records.length === 0) return false;
  const applied = table === 'links'
    ? await applyRemoteLinksBatch(records as Link[])
    : await applyRemoteCollectionsBatch(records as Collection[]);
  return applied.length > 0;
}

/**
 * Apply a single row delivered by the realtime channel (INSERT/UPDATE carry
 * the full new row), skipping a network round trip. Idempotent and
 * LWW-guarded, so it is safe if the same row also arrives via a pull.
 */
export async function applyRealtimeRow(
  table: Table,
  row: { id: string; data: unknown; updated_at: string; deleted_at: string | null; edited_at?: string | null },
): Promise<boolean> {
  return applyRows(table, [row as RemoteRow]);
}

// ── Push ────────────────────────────────────────────────────────────────────

async function pushOutbox(): Promise<number> {
  const entries = await getOutboxEntries();
  if (entries.length === 0) return 0;
  // Collections first: sync_push drops a link's collectionId when that
  // collection doesn't exist server-side yet.
  const cols = await pushKind('collections', entries.filter((e) => e.kind === 'collection'), getCollectionsByIdsIncludingDeleted);
  const links = await pushKind('links', entries.filter((e) => e.kind === 'link'), getLinksByIdsIncludingDeleted);
  return cols + links;
}

async function pushKind(
  table: Table,
  entries: OutboxEntry[],
  readBatch: (ids: string[]) => Promise<Map<string, Link | Collection>>,
): Promise<number> {
  if (entries.length === 0) return 0;
  const records = await readBatch(entries.map((e) => e.id));

  const missing = entries.filter((e) => !records.has(e.id));
  if (missing.length) await removeOutboxEntries(missing);

  let pushed = 0;
  // Each chunk is committed (server rows applied locally, outbox entries
  // cleared) before the next is sent, so a failure part-way loses nothing
  // that already reached the server.
  for (const batch of chunk(entries.filter((e) => records.has(e.id)), SYNC_PAGE)) {
    const payload = batch.map((e) => {
      const rec = records.get(e.id)!;
      // notificationId is an OS-local scheduled-notification id: meaningless
      // on any other device, so it never leaves this one.
      const data = 'notificationId' in rec ? { ...rec, notificationId: undefined } : rec;
      return {
        id: rec.id,
        data,
        deleted_at: rec.deletedAt ?? null,
        edited_at: rec.updatedAt ?? rec.createdAt,
      };
    });
    const { data, error } = await supabase.rpc('sync_push', { p_table: table, p_rows: payload });
    if (error) throw error;
    // The server returns its current row for every id sent, whether ours won
    // or not; adopting it converges this device. A local edit made after the
    // snapshot above is newer, so remoteWins keeps it, and the outbox seq
    // guard keeps its entry queued.
    const serverRows = (data ?? []) as RemoteRow[];
    await applyRows(table, serverRows);
    if (recentEchoes.size > MAX_ECHOES) recentEchoes.clear();
    for (const r of serverRows) recentEchoes.add(echoKey(table, r));
    await removeOutboxEntries(batch);
    pushed += batch.length;
  }
  return pushed;
}

// ── Heartbeat ───────────────────────────────────────────────────────────────

/**
 * Best-effort: record that this device is caught up, for the sync-status
 * screen. Throttled by the caller. Never throws.
 */
async function reportDeviceSynced(userId: string): Promise<void> {
  try {
    const deviceId = await getAppId();
    const { error } = await supabase
      .from('device_sync_state')
      .upsert(
        {
          user_id: userId,
          device_id: deviceId,
          device_name: deviceLabel(),
          last_synced_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,device_id' },
      );
    if (!error) lastHeartbeatAt = Date.now();
  } catch {
    // Non-fatal: the sync itself already succeeded.
  }
}

/** Human-readable device name for the heartbeat: the OS-assigned name when
 * available, else model + platform. */
function deviceLabel(): string {
  const os = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;
  const name = Device.deviceName?.trim();
  if (name) return name;
  const model = Device.modelName?.trim();
  if (model) return `${model} · ${os}`;
  return `Linkverse app · ${os}`;
}

// ── Leaving Pro: the server copy ───────────────────────────────────────────

const DOWNLOAD_PAGE = 500;

/**
 * Bring the server copy down to this device (LWW, so nothing newer here is
 * overwritten), then delete everything this account has on our servers. Works
 * on Free: reading and deleting your own rows is always allowed; only
 * uploading needs Pro. Sync stays off afterwards until the user opts in again.
 */
export async function downloadAndDeleteCloudCopy(userId: string): Promise<{ links: number; collections: number }> {
  if (syncing) throw new Error('A sync is in progress. Try again in a moment.');
  // Collections first: links reference them.
  let linksApplied = false;
  for (const table of ['collections', 'links'] as const) {
    for (let from = 0; ; from += DOWNLOAD_PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select('id, data, updated_at, deleted_at, edited_at')
        .order('updated_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + DOWNLOAD_PAGE - 1);
      if (error) throw error;
      const rows = (data ?? []) as RemoteRow[];
      if ((await applyRows(table, rows)) && table === 'links') linksApplied = true;
      if (rows.length < DOWNLOAD_PAGE) break;
    }
  }
  if (linksApplied) await dedupeLinksByUrl();

  const { data, error } = await supabase.rpc('delete_my_cloud_data');
  if (error) throw error;
  await resetSyncProgress(userId);
  await refreshSyncAccess(userId).catch(() => null);
  setSyncState('off');
  return (data ?? { links: 0, collections: 0 }) as { links: number; collections: number };
}
