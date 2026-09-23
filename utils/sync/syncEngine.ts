// Mobile sync engine — local-first, server-readable rows, per-record LWW.
//
// runSync(userId): pull remote changes since the last cursor, then push the
// local outbox. Each record is stored as a plaintext JSON blob in the server's
// `data` column; the Supabase database (RLS + row ownership) is what keeps a
// user's rows private. Conflict resolution is Last-Write-Wins on the
// server-stamped `updated_at`.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../supabase';
import { getAppId } from '../idGenerator';
import { setClockSkewMs } from '../clockSkew';
import {
  getOutboxEntries,
  removeOutboxEntries,
  getLinkByIdIncludingDeleted,
  getCollectionByIdIncludingDeleted,
  getLinksByIdsIncludingDeleted,
  getCollectionsByIdsIncludingDeleted,
  applyRemoteLink,
  applyRemoteCollection,
  applyRemoteLinksBatch,
  applyRemoteCollectionsBatch,
  seedOutboxFromLocal,
  dedupeLinksByUrl,
  type OutboxEntry,
} from '../db';
import type { Link, Collection } from '../../interfaces/interfaces';

const PAGE = 200;
const EPOCH = '1970-01-01T00:00:00.000Z';
const cursorKey = (userId: string, table: string) => `lv-pullcursor-${userId}-${table}`;
const migratedKey = (userId: string) => `lv-migrated-${userId}`;
// One-time flag: forces a full re-pull (cursor reset to EPOCH) exactly once
// per user after the plan §5.1 cursor fix ships. See forceFullRepullOnce().
const repullKey = (userId: string) => `lv-cursor-repull-v1-${userId}`;

/**
 * The pull cursor used to be a bare `updated_at` ISO string with a strict
 * `>` comparison. Postgres's `now()` (what the server's touch_updated_at
 * trigger stamps every row with) is the TRANSACTION timestamp, constant for
 * every row touched by one statement — and pushKind() below sends the whole
 * outbox in a single upsert. So a push of more than PAGE rows (a first sync
 * of a library over 200 links, or any bulk import) stamps all of them with
 * the exact same updated_at, and once the old cursor advanced past that
 * timestamp, every row past the first page of that batch became permanently
 * unreachable — confirmed live against the production schema, not
 * theoretical. The fix: a composite (updated_at, id) keyset cursor, so ties
 * are broken by id instead of being skipped entirely.
 */
interface Cursor {
  ts: string;
  id: string;
}

function parseCursor(raw: string | null): Cursor {
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.ts === 'string' && typeof parsed.id === 'string') return parsed;
    } catch {
      // Legacy format: a bare ISO timestamp string written before the
      // composite cursor existed. '' sorts before every real id, so
      // resuming as (ts, '') continues from exactly where the old cursor
      // left off instead of skipping or re-fetching a page.
      return { ts: raw, id: '' };
    }
  }
  return { ts: EPOCH, id: '' };
}

/**
 * Forces one full re-pull (cursor reset to EPOCH) per user, once, the first
 * time sync runs after the composite-cursor fix ships. Devices that hit the
 * tie bug above already have rows stuck behind a cursor that has moved past
 * their shared timestamp — no incremental pull will ever reach them, because
 * the new composite cursor still starts from wherever the old one left off.
 * Only a full re-pull recovers them. Safe to force unconditionally:
 * applyRow() is idempotent and LWW-guarded, so re-receiving already-current
 * rows costs one expensive background sync, not a correctness risk.
 */
async function forceFullRepullOnce(userId: string): Promise<void> {
  if (await AsyncStorage.getItem(repullKey(userId))) return;
  await AsyncStorage.removeItem(cursorKey(userId, 'links'));
  await AsyncStorage.removeItem(cursorKey(userId, 'collections'));
  await AsyncStorage.setItem(repullKey(userId), '1');
}

export type Table = 'links' | 'collections';

interface RemoteRow {
  id: string;
  data: Link | Collection;
  updated_at: string;
  deleted_at: string | null;
}

interface UploadRow {
  id: string;
  user_id: string;
  data: Link | Collection;
  deleted_at: string | null;
}

let syncing = false;

// ── Observable sync status ──────────────────────────────────────────────────
// A tiny pub/sub so UI (e.g. the home-screen sync indicator) can reflect the
// live state of the engine without polling. 'synced' is the resting "up to
// date" state; 'idle' is the same visually but means "hasn't run yet".
export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';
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

const ms = (iso: string | undefined): number => {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return isNaN(t) ? 0 : t;
};

/** Pull-then-push one full cycle for the given user. */
export async function runSync(userId: string): Promise<{ ok: boolean; reason?: string }> {
  if (syncing) return { ok: false, reason: 'busy' };
  syncing = true;
  setSyncState('syncing');
  try {
    // First sync for this user: seed the outbox with all pre-existing local
    // records so a library that predates sync gets uploaded.
    if (!(await AsyncStorage.getItem(migratedKey(userId)))) {
      await seedOutboxFromLocal();
      await AsyncStorage.setItem(migratedKey(userId), '1');
    }
    await forceFullRepullOnce(userId);
    // Best-effort; measureClockSkewMs() never throws. Runs before the pull/
    // push below so this cycle's own local writes (e.g. applying a remote
    // row, or a concurrent local edit) already use the corrected clock.
    const skew = await measureClockSkewMs();
    if (skew !== null) await setClockSkewMs(skew);
    const linksChanged = await pullTable('links', userId);
    await pullTable('collections', userId);
    // Dedup is a full-table scan — only worth running when a link actually
    // came in. Most cycles pull zero rows, so this skips it most of the time.
    if (linksChanged) await dedupeLinksByUrl();
    await pushOutbox(userId);
    await reportDeviceSynced(userId);
    setSyncState('synced');
    return { ok: true };
  } catch (e) {
    setSyncState('error');
    return { ok: false, reason: (e as Error).message };
  } finally {
    syncing = false;
  }
}

/**
 * Best-effort heartbeat: record that this device is caught up as of now, so
 * other devices (or a settings screen) can tell if everyone is in sync.
 * Never throws — a failed heartbeat write must not fail the sync itself.
 */
/**
 * Best-effort measurement of (server time − device time), used to correct
 * locally-stamped LWW timestamps (plan §8.5). Reads the `Date` response
 * header from a bare, unauthenticated-body REST call (a raw fetch, not the
 * supabase-js client — postgrest-js doesn't expose response headers) rather
 * than any application data. The midpoint of the request's local send/
 * receive timestamps stands in for "device time when the server's Date was
 * current", which bounds the error to roughly half the round trip — not
 * NTP-grade, but enough to catch a device clock that's off by minutes,
 * hours, or days, which is the actual failure mode this fixes.
 */
async function measureClockSkewMs(): Promise<number | null> {
  try {
    const t0 = Date.now();
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: SUPABASE_ANON_KEY },
    });
    const t1 = Date.now();
    const dateHeader = res.headers.get('date');
    if (!dateHeader) return null;
    const serverMs = Date.parse(dateHeader);
    if (isNaN(serverMs)) return null;
    const deviceMidpointMs = (t0 + t1) / 2;
    return serverMs - deviceMidpointMs;
  } catch {
    return null;
  }
}

async function reportDeviceSynced(userId: string): Promise<void> {
  try {
    const deviceId = await getAppId();
    await supabase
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
  } catch {
    // Non-fatal — sync itself already succeeded by the time this runs.
  }
}

/**
 * A human-readable name for this device, stored on the heartbeat so the
 * sync-status screen can name devices (like the active-sessions screen does)
 * instead of showing a generic "this/other device". Prefers the OS-assigned
 * device name ("Piyush's iPhone"), falling back to model + platform.
 */
function deviceLabel(): string {
  const os = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;
  const name = Device.deviceName?.trim();
  if (name) return name;
  const model = Device.modelName?.trim();
  if (model) return `${model} · ${os}`;
  return `Linkverse app · ${os}`;
}

/** Resolve the current user from the session and sync. */
export async function syncNow(): Promise<{ ok: boolean; reason?: string }> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) return { ok: false, reason: 'no-session' };
  return runSync(userId);
}

/** Stamps a raw remote row's sync metadata onto its payload (server columns
 * are authoritative), or returns null for a malformed/empty payload — shared
 * by the single-row and batched apply paths below. */
function stampRecord(row: RemoteRow): (Link | Collection) | null {
  const record = row.data;
  if (!record || typeof record !== 'object') return null;
  record.updatedAt = row.updated_at;
  record.deletedAt = row.deleted_at ?? undefined;
  return record;
}

/** Returns true if at least one row was actually applied (used to decide whether dedup is worth running). */
async function pullTable(table: Table, userId: string): Promise<boolean> {
  let cursor = parseCursor(await AsyncStorage.getItem(cursorKey(userId, table)));
  let appliedAny = false;
  for (;;) {
    // Keyset pagination on (updated_at, id): strictly-greater updated_at, OR
    // an updated_at tie broken by id. Ties are expected (see the Cursor doc
    // comment above) — this is what makes them safe instead of silently
    // dropping every row past the first page that shares one.
    const { data, error } = await supabase
      .from(table)
      .select('id, data, updated_at, deleted_at')
      .eq('user_id', userId)
      .or(`updated_at.gt.${cursor.ts},and(updated_at.eq.${cursor.ts},id.gt.${cursor.id})`)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    const rows = (data ?? []) as RemoteRow[];
    if (await applyRowsBatch(table, rows)) appliedAny = true;
    if (rows.length > 0) {
      const last = rows[rows.length - 1];
      cursor = { ts: last.updated_at, id: last.id };
      await AsyncStorage.setItem(cursorKey(userId, table), JSON.stringify(cursor));
    }
    if (rows.length < PAGE) break;
  }
  return appliedAny;
}

/**
 * Applies a page of rows in one transaction (via applyRemoteLinksBatch /
 * applyRemoteCollectionsBatch) instead of one getLinkById + applyRemoteLink
 * round trip per row — plan §8.2: a 1,000-link first sync previously meant
 * ~3,000 sequential SQLite statements just for this step. Returns true if
 * at least one row was actually applied (LWW-guarded per row, same rule as
 * the single-row applyRow below).
 */
async function applyRowsBatch(table: Table, rows: RemoteRow[]): Promise<boolean> {
  const records = rows.map(stampRecord).filter((r): r is Link | Collection => r !== null);
  if (records.length === 0) return false;
  const applied = table === 'links'
    ? await applyRemoteLinksBatch(records as Link[])
    : await applyRemoteCollectionsBatch(records as Collection[]);
  return applied.length > 0;
}

/** Single-row counterpart used by applyRealtimeRow — a realtime event
 * delivers exactly one row, so there's nothing to batch. Returns true if the
 * row was actually written locally (false if skipped: malformed, or local
 * copy already newer). */
async function applyRow(table: Table, row: RemoteRow): Promise<boolean> {
  const record = stampRecord(row);
  if (!record) return false;

  if (table === 'links') {
    const local = await getLinkByIdIncludingDeleted(record.id);
    if (!local || ms(row.updated_at) >= ms(local.updatedAt ?? local.createdAt)) {
      await applyRemoteLink(record as Link);
      return true;
    }
    return false;
  } else {
    const local = await getCollectionByIdIncludingDeleted(record.id);
    if (!local || ms(row.updated_at) >= ms(local.updatedAt ?? local.createdAt)) {
      await applyRemoteCollection(record as Collection);
      return true;
    }
    return false;
  }
}

/**
 * Apply a single row handed to us directly by the realtime channel's event
 * payload (INSERT/UPDATE carry the full new row). Skips the network round
 * trip a full pullTable() would need. Safe to call even if the row was
 * already applied elsewhere — applyRow() is idempotent (LWW-checked).
 */
export async function applyRealtimeRow(
  table: Table,
  row: { id: string; data: unknown; updated_at: string; deleted_at: string | null },
): Promise<boolean> {
  return applyRow(table, row as RemoteRow);
}

// Match the pull page size — keeps the upload symmetric with the pull, and
// bounds both the request body size and (now moot after plan §5.1, but
// still good hygiene) how many rows can end up sharing one server-stamped
// updated_at from a single upsert statement.
const UPLOAD_CHUNK = PAGE;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function pushOutbox(userId: string): Promise<void> {
  const entries = await getOutboxEntries();
  if (entries.length === 0) return;
  await pushKind('links', entries.filter(e => e.kind === 'link'), userId, getLinksByIdsIncludingDeleted);
  await pushKind('collections', entries.filter(e => e.kind === 'collection'), userId, getCollectionsByIdsIncludingDeleted);
}

async function pushKind(
  table: Table,
  entries: OutboxEntry[],
  userId: string,
  readBatch: (ids: string[]) => Promise<Map<string, Link | Collection>>,
): Promise<void> {
  if (entries.length === 0) return;

  // One batched read for the whole outbox instead of one getLinkById per
  // entry (plan §8.2) — the sync engine used to pay a full round trip per
  // pending edit just to snapshot what to upload.
  const records = await readBatch(entries.map(e => e.id));

  const payload: UploadRow[] = [];
  const present: OutboxEntry[] = [];
  const missing: OutboxEntry[] = [];

  for (const e of entries) {
    const rec = records.get(e.id);
    if (!rec) {
      missing.push(e);
      continue;
    }
    // notificationId is an OS-local scheduled-notification id (plan §8.4) —
    // meaningless on any device other than the one that scheduled it, so it
    // never leaves this device. 'notificationId' in rec narrows table to
    // 'links' here (Collection has no such field).
    const data = 'notificationId' in rec ? { ...rec, notificationId: undefined } : rec;
    payload.push({
      id: rec.id,
      user_id: userId,
      data,
      deleted_at: rec.deletedAt ?? null,
    });
    present.push(e);
  }

  if (missing.length) await removeOutboxEntries(missing);
  if (payload.length === 0) return;

  // Chunked at UPLOAD_CHUNK instead of one unbounded upsert for the entire
  // outbox — a 1,000-link first sync previously sent (and echoed back) one
  // giant request instead of a handful of PAGE-sized ones.
  const echoedRows: RemoteRow[] = [];
  for (const batch of chunk(payload, UPLOAD_CHUNK)) {
    const { data, error } = await supabase
      .from(table)
      .upsert(batch, { onConflict: 'user_id,id' })
      .select('id, data, updated_at, deleted_at');
    if (error) throw error;
    echoedRows.push(...((data ?? []) as RemoteRow[]));
  }

  // Reflect the server-stamped updated_at back into local rows (one
  // transaction for the whole batch — see applyRowsBatch) so they're no
  // longer considered dirty, then clear them from the outbox.
  await applyRowsBatch(table, echoedRows);
  await removeOutboxEntries(present);
}
