// Whether this account may sync, and the storage-consent state behind it.
//
// Sync is a Pro feature. Free keeps links on this device only: nothing is
// uploaded and no sync request is made. A Pro account syncs only after the
// user has accepted the storage notice (SYNC_NOTICE) for their current
// subscription. The server enforces the same rule (can_sync() in
// supabase/migrations/20260924120000_pro_gated_sync.sql); this module is the
// client-side gate every sync path checks first, so a Free device never sends
// a write in the first place.
//
// Source of truth is the get_sync_access() RPC (a read). The last answer is
// kept in memory for the UI and in AsyncStorage for headless contexts
// (background task, share intent) that start without the providers.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';

/** Bump when the notice text changes materially; stored with the consent. */
export const SYNC_NOTICE_VERSION = 1;

export interface SyncAccess {
  userId: string;
  /** Active Pro subscription. */
  entitled: boolean;
  /** Accepted the storage notice for the current subscription. */
  consented: boolean;
  /** Rows for this account exist on our servers (links, collections, devices). */
  hasCloudData: boolean;
  checkedAt: number;
}

const cacheKey = (userId: string) => `lv-sync-access-${userId}`;
// Set when the user accepted the notice before opening checkout; turned into a
// server-side consent the first time the account shows up as Pro.
const preAckKey = (userId: string) => `lv-sync-consent-ack-${userId}`;
const PRE_ACK_TTL_MS = 7 * 24 * 60 * 60_000;

let current: SyncAccess | null = null;
const listeners = new Set<(a: SyncAccess | null) => void>();

function publish(next: SyncAccess | null): void {
  current = next;
  listeners.forEach((fn) => fn(next));
}

export function getSyncAccess(): SyncAccess | null {
  return current;
}

export function subscribeSyncAccess(fn: (a: SyncAccess | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Synchronous gate: true only when the last known answer for this user says
 * Pro + consent. Unknown means no. */
export function isSyncAllowed(userId: string | null | undefined): boolean {
  return !!userId && current?.userId === userId && current.entitled && current.consented;
}

interface AccessRow {
  entitled: boolean;
  consented: boolean;
  has_cloud_data: boolean;
}

function fromRow(userId: string, row: AccessRow): SyncAccess {
  return {
    userId,
    entitled: !!row.entitled,
    consented: !!row.consented,
    hasCloudData: !!row.has_cloud_data,
    checkedAt: Date.now(),
  };
}

/** Publish an answer to the gate (and its cache). */
export async function storeSyncAccess(access: SyncAccess): Promise<void> {
  publish(access);
  await AsyncStorage.setItem(cacheKey(access.userId), JSON.stringify(access)).catch(() => {});
}

/** Ask the server. On failure keeps the previous answer (null if none). */
export async function refreshSyncAccess(userId: string): Promise<SyncAccess | null> {
  const { data, error } = await supabase.rpc('get_sync_access');
  if (error || !data) return current?.userId === userId ? current : null;
  const access = fromRow(userId, data as AccessRow);
  await storeSyncAccess(access);
  return access;
}

/**
 * The access answer for this user, fetched when missing or older than maxAgeMs.
 * Falls back to the cached answer when offline; with nothing cached it
 * returns null, which every caller treats as "don't sync".
 */
export async function ensureSyncAccess(userId: string, maxAgeMs = 15 * 60_000): Promise<SyncAccess | null> {
  if (current?.userId === userId && Date.now() - current.checkedAt < maxAgeMs) return current;
  const fresh = await refreshSyncAccess(userId);
  if (fresh) return fresh;
  const raw = await AsyncStorage.getItem(cacheKey(userId)).catch(() => null);
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw) as SyncAccess;
    if (cached.userId !== userId) return null;
    publish(cached);
    return cached;
  } catch {
    return null;
  }
}

/** Record consent server-side for the current subscription. Throws if the
 * account isn't Pro. Returns the new answer without publishing it: the
 * caller resets sync progress first, then publishes (which starts sync). */
export async function acceptSyncConsent(userId: string): Promise<SyncAccess> {
  const { data, error } = await supabase.rpc('accept_sync_consent', { p_notice_version: SYNC_NOTICE_VERSION });
  if (error) throw error;
  await AsyncStorage.removeItem(preAckKey(userId)).catch(() => {});
  return fromRow(userId, data as AccessRow);
}

/** The user accepted the notice before opening checkout. */
export async function rememberPreCheckoutConsent(userId: string): Promise<void> {
  await AsyncStorage.setItem(preAckKey(userId), JSON.stringify({ v: SYNC_NOTICE_VERSION, at: Date.now() }));
}

export async function hasPreCheckoutConsent(userId: string): Promise<boolean> {
  const raw = await AsyncStorage.getItem(preAckKey(userId)).catch(() => null);
  if (!raw) return false;
  try {
    const { v, at } = JSON.parse(raw) as { v: number; at: number };
    return v === SYNC_NOTICE_VERSION && Date.now() - at < PRE_ACK_TTL_MS;
  } catch {
    return false;
  }
}

/** Drop the in-memory answer (sign-out / account switch). */
export function clearSyncAccess(): void {
  publish(null);
}

/** Server error meaning "this account may not sync" (see the migration). */
export function isSyncNotAllowedError(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null;
  return err?.code === '42501' || /sync_not_allowed|row-level security/i.test(err?.message ?? '');
}
