// In-memory stand-ins for utils/supabase, utils/db, utils/idGenerator and
// expo-device, used by test/sync-suite.ts to drive the real sync engine.
// The fake server mirrors the SQL in
// supabase/migrations/20260923081451_sync_edit_clock_and_rpcs.sql: LWW on
// (edited_at, is_deleted, data) with no-op writes skipped, and a keyset pull on
// (updated_at, id). Keep the two in step when either changes.
//
// Sync gating mirrors 20260924120000_pro_gated_sync.sql: sync_pull/sync_push
// and every write fail with 42501 unless the account is Pro AND consented;
// reading and deleting your own rows is always allowed.

import { remoteWins, defaultCollectionRecords, isoMs } from '../../utils/sync/contract';

type Table = 'links' | 'collections';
type Rec = { id: string; createdAt: string; updatedAt?: string; deletedAt?: string; [k: string]: unknown };
interface ServerRow { id: string; data: Rec; updated_at: string; deleted_at: string | null; edited_at: string }

// ── fake server ──────────────────────────────────────────────────────────────
let tick = 0;
const serverNow = () => new Date(Date.UTC(2026, 8, 23) + ++tick).toISOString();

export const server = {
  tables: { links: new Map<string, ServerRow>(), collections: new Map<string, ServerRow>() },
  calls: { sync_pull: 0, sync_push: 0, heartbeat: 0, get_sync_access: 0, accept_sync_consent: 0, delete_my_cloud_data: 0, select: 0 },
  /** Every request the engine made, in order (for "Free makes no writes"). */
  log: [] as string[],
  access: { entitled: true, consented: true },
  failPushOnCall: 0,
  failPullOnCall: 0,
  onPush: null as null | ((table: Table, call: number) => void),
  reset() {
    this.tables.links.clear();
    this.tables.collections.clear();
    this.calls = { sync_pull: 0, sync_push: 0, heartbeat: 0, get_sync_access: 0, accept_sync_consent: 0, delete_my_cloud_data: 0, select: 0 };
    this.log = [];
    this.access = { entitled: true, consented: true };
    this.failPushOnCall = 0;
    this.failPullOnCall = 0;
    this.onPush = null;
  },
  put(table: Table, rec: Rec, editedAt: string, deletedAt: string | null = null) {
    this.tables[table].set(rec.id, { id: rec.id, data: rec, updated_at: serverNow(), deleted_at: deletedAt, edited_at: editedAt });
  },
};

function tupleGreater(a: ServerRow, b: ServerRow): boolean {
  const ea = isoMs(a.edited_at), eb = isoMs(b.edited_at);
  if (ea !== eb) return ea > eb;
  const da = a.deleted_at ? 1 : 0, db = b.deleted_at ? 1 : 0;
  if (da !== db) return da > db;
  return JSON.stringify(a.data) > JSON.stringify(b.data);
}

const canSync = () => server.access.entitled && server.access.consented;
const notAllowed = () => Promise.resolve({ data: null, error: { code: '42501', message: 'sync_not_allowed' } });
const accessRow = () => ({
  entitled: server.access.entitled,
  consented: server.access.entitled && server.access.consented,
  has_cloud_data: server.tables.links.size + server.tables.collections.size > 0,
});

function rpc(name: string, args: any): Promise<{ data: unknown; error: unknown }> {
  server.log.push(`rpc:${name}`);
  if (name === 'get_sync_access') {
    server.calls.get_sync_access++;
    return Promise.resolve({ data: accessRow(), error: null });
  }
  if (name === 'accept_sync_consent') {
    server.calls.accept_sync_consent++;
    if (!server.access.entitled) return notAllowed();
    server.access.consented = true;
    return Promise.resolve({ data: accessRow(), error: null });
  }
  if (name === 'delete_my_cloud_data') {
    server.calls.delete_my_cloud_data++;
    const out = { links: server.tables.links.size, collections: server.tables.collections.size };
    server.tables.links.clear();
    server.tables.collections.clear();
    server.access.consented = false;
    return Promise.resolve({ data: out, error: null });
  }
  if ((name === 'sync_pull' || name === 'sync_push') && !canSync()) {
    if (name === 'sync_push') server.calls.sync_push++;
    else server.calls.sync_pull++;
    return notAllowed();
  }
  if (name === 'sync_pull') {
    server.calls.sync_pull++;
    if (server.failPullOnCall && server.calls.sync_pull === server.failPullOnCall) {
      return Promise.resolve({ data: null, error: new Error('injected pull failure') });
    }
    const lim = args.p_limit as number;
    const page = (table: Table) => {
      const c = args.p_cursor?.[table] ?? { ts: '1970-01-01T00:00:00.000Z', id: '' };
      return [...server.tables[table].values()]
        .filter((r) => r.updated_at > c.ts || (r.updated_at === c.ts && r.id > c.id))
        .sort((a, b) => (a.updated_at === b.updated_at ? (a.id < b.id ? -1 : 1) : a.updated_at < b.updated_at ? -1 : 1))
        .slice(0, lim)
        .map((r) => JSON.parse(JSON.stringify(r)));
    };
    return Promise.resolve({
      data: { links: page('links'), collections: page('collections'), limit: lim, server_now: new Date().toISOString() },
      error: null,
    });
  }
  if (name === 'sync_push') {
    const call = ++server.calls.sync_push;
    const table = args.p_table as Table;
    server.onPush?.(table, call);
    if (server.failPushOnCall && call === server.failPushOnCall) {
      return Promise.resolve({ data: null, error: new Error('injected push failure') });
    }
    const out: ServerRow[] = [];
    for (const r of args.p_rows as any[]) {
      const data = JSON.parse(JSON.stringify(r.data));
      delete data.notificationId;
      const incoming: ServerRow = { id: r.id, data, updated_at: '', deleted_at: r.deleted_at, edited_at: r.edited_at };
      const existing = server.tables[table].get(r.id);
      if (!existing || tupleGreater(incoming, existing)) {
        incoming.updated_at = serverNow();
        server.tables[table].set(r.id, incoming);
      }
      out.push(JSON.parse(JSON.stringify(server.tables[table].get(r.id))));
    }
    return Promise.resolve({ data: out, error: null });
  }
  return Promise.resolve({ data: null, error: new Error(`unknown rpc ${name}`) });
}

export const supabase = {
  rpc,
  from(table: string) {
    return {
      upsert: async () => {
        server.log.push(`upsert:${table}`);
        if (!canSync()) return { error: { code: '42501', message: 'row-level security' } };
        server.calls.heartbeat++;
        return { error: null };
      },
      // select(...).order(...).order(...).range(from, to): the owner may
      // always read their own rows.
      select(_cols: string) {
        const q = {
          order: () => q,
          range: async (from: number, to: number) => {
            server.log.push(`select:${table}`);
            server.calls.select++;
            const rows = [...server.tables[table as Table].values()]
              .sort((a, b) => (a.updated_at === b.updated_at ? (a.id < b.id ? -1 : 1) : a.updated_at < b.updated_at ? -1 : 1))
              .slice(from, to + 1)
              .map((r) => JSON.parse(JSON.stringify(r)));
            return { data: rows, error: null };
          },
        };
        return q;
      },
    };
  },
  auth: {
    getUser: async () => ({ data: { user: { id: 'user-1' } } }),
    getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }),
  },
};

export const SUPABASE_URL = 'https://fake.supabase.co';
export const SUPABASE_ANON_KEY = 'fake';
export let lastDeviceIdHeader: string | null = null;
export function setDeviceIdHeader(id: string | null): void {
  lastDeviceIdHeader = id;
}

// ── fake local db ────────────────────────────────────────────────────────────
export interface OutboxEntry { id: string; kind: 'link' | 'collection'; seq: number }

export const local = {
  links: new Map<string, Rec>(),
  collections: new Map<string, Rec>(),
  outbox: new Map<string, number>(),
  seq: 0,
  dedupeRuns: 0,
  reset() {
    this.links.clear();
    this.collections.clear();
    this.outbox.clear();
    this.seq = 0;
    this.dedupeRuns = 0;
  },
  /** A genuine local edit: stamps the edit time and queues it, like db.ts. */
  edit(kind: 'link' | 'collection', rec: Rec, at: string) {
    const stamped = { ...rec, updatedAt: at };
    (kind === 'link' ? this.links : this.collections).set(rec.id, stamped);
    this.outbox.set(`${kind}:${rec.id}`, ++this.seq);
  },
};

export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  return [...local.outbox.entries()].map(([k, seq]) => {
    const [kind, id] = k.split(/:(.*)/s) as ['link' | 'collection', string];
    return { id, kind, seq };
  });
}

export async function removeOutboxEntries(entries: OutboxEntry[]): Promise<void> {
  for (const e of entries) {
    const key = `${e.kind}:${e.id}`;
    if (local.outbox.get(key) === e.seq) local.outbox.delete(key);
  }
}

async function readMany(map: Map<string, Rec>, ids: string[]) {
  const out = new Map<string, any>();
  for (const id of ids) {
    const r = map.get(id);
    if (r) out.set(id, JSON.parse(JSON.stringify(r)));
  }
  return out;
}
export const getLinksByIdsIncludingDeleted = (ids: string[]) => readMany(local.links, ids);
export const getCollectionsByIdsIncludingDeleted = (ids: string[]) => readMany(local.collections, ids);

async function applyMany(map: Map<string, Rec>, recs: Rec[]): Promise<string[]> {
  const applied: string[] = [];
  for (const r of recs) {
    if (remoteWins(r as any, (map.get(r.id) ?? null) as any)) {
      map.set(r.id, JSON.parse(JSON.stringify(r)));
      applied.push(r.id);
    }
  }
  return applied;
}
export const applyRemoteLinksBatch = (recs: Rec[]) => applyMany(local.links, recs);
export const applyRemoteCollectionsBatch = (recs: Rec[]) => applyMany(local.collections, recs);

export async function seedOutboxFromLocal(): Promise<void> {
  for (const id of local.links.keys()) if (!local.outbox.has(`link:${id}`)) local.outbox.set(`link:${id}`, ++local.seq);
  for (const id of local.collections.keys()) if (!local.outbox.has(`collection:${id}`)) local.outbox.set(`collection:${id}`, ++local.seq);
}

export async function seedDefaultCollectionsIfEmpty(): Promise<boolean> {
  if (local.collections.size > 0) return false;
  for (const d of defaultCollectionRecords()) {
    local.collections.set(d.id, { ...d, updatedAt: d.editedAt });
    local.outbox.set(`collection:${d.id}`, ++local.seq);
  }
  return true;
}

export async function dedupeLinksByUrl(): Promise<string[]> {
  local.dedupeRuns++;
  return [];
}

// ── idGenerator / expo-device ────────────────────────────────────────────────
export const getAppId = async () => 'device-test';
export const deviceName = 'Test Phone';
export const modelName = 'Test';
