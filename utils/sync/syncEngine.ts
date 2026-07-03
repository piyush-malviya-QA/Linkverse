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
import { supabase } from '../supabase';
import { getAppId } from '../idGenerator';
import {
  getOutboxEntries,
  removeOutboxEntries,
  getLinkByIdIncludingDeleted,
  getCollectionByIdIncludingDeleted,
  applyRemoteLink,
  applyRemoteCollection,
  seedOutboxFromLocal,
  dedupeLinksByUrl,
  type OutboxEntry,
} from '../db';
import type { Link, Collection } from '../../interfaces/interfaces';

const PAGE = 200;
const EPOCH = '1970-01-01T00:00:00.000Z';
const cursorKey = (userId: string, table: string) => `lv-pullcursor-${userId}-${table}`;
const migratedKey = (userId: string) => `lv-migrated-${userId}`;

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

/** Returns true if at least one row was actually applied (used to decide whether dedup is worth running). */
async function pullTable(table: Table, userId: string): Promise<boolean> {
  let cursor = (await AsyncStorage.getItem(cursorKey(userId, table))) || EPOCH;
  let appliedAny = false;
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select('id, data, updated_at, deleted_at')
      .eq('user_id', userId)
      .gt('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    const rows = (data ?? []) as RemoteRow[];
    for (const row of rows) {
      if (await applyRow(table, row)) appliedAny = true;
      if (ms(row.updated_at) > ms(cursor)) cursor = row.updated_at;
    }
    await AsyncStorage.setItem(cursorKey(userId, table), cursor);
    if (rows.length < PAGE) break;
  }
  return appliedAny;
}

/** Returns true if the row was actually written locally (false if skipped: malformed, or local copy already newer). */
async function applyRow(table: Table, row: RemoteRow): Promise<boolean> {
  const record = row.data;
  if (!record || typeof record !== 'object') {
    // Malformed / empty payload — skip, don't fail the sync.
    return false;
  }
  // Server columns are authoritative for the sync metadata.
  record.updatedAt = row.updated_at;
  record.deletedAt = row.deleted_at ?? undefined;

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

async function pushOutbox(userId: string): Promise<void> {
  const entries = await getOutboxEntries();
  if (entries.length === 0) return;
  await pushKind('links', entries.filter(e => e.kind === 'link'), userId, getLinkByIdIncludingDeleted);
  await pushKind('collections', entries.filter(e => e.kind === 'collection'), userId, getCollectionByIdIncludingDeleted);
}

async function pushKind(
  table: Table,
  entries: OutboxEntry[],
  userId: string,
  read: (id: string) => Promise<Link | Collection | null>,
): Promise<void> {
  if (entries.length === 0) return;

  const payload: UploadRow[] = [];
  const present: OutboxEntry[] = [];
  const missing: OutboxEntry[] = [];

  for (const e of entries) {
    const rec = await read(e.id);
    if (!rec) {
      missing.push(e);
      continue;
    }
    payload.push({
      id: rec.id,
      user_id: userId,
      data: rec,
      deleted_at: rec.deletedAt ?? null,
    });
    present.push(e);
  }

  if (missing.length) await removeOutboxEntries(missing);
  if (payload.length === 0) return;

  const { data, error } = await supabase
    .from(table)
    .upsert(payload, { onConflict: 'user_id,id' })
    .select('id, data, updated_at, deleted_at');
  if (error) throw error;

  // Reflect the server-stamped updated_at back into local rows so they're no
  // longer considered dirty, then clear them from the outbox.
  for (const row of (data ?? []) as RemoteRow[]) {
    await applyRow(table, row);
  }
  await removeOutboxEntries(present);
}
