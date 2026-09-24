// Offline tests for the sync contract (shared vectors) and the mobile sync
// engine, driven against in-memory fakes of the server and the local DB
// (test/stubs/sync-fakes.ts).
//
// Usage: npx tsx test/sync-suite.ts

import './shim';

import * as path from 'path';
import Module from 'module';
import vectors from './fixtures/sync-vectors.json';

// Route the engine's I/O modules to the fakes. Must run before the engine is
// required below.
const fakes = path.join(__dirname, 'stubs', 'sync-fakes.ts');
type Resolver = (this: unknown, request: string, parent: { filename?: string } | undefined, isMain: boolean, options: unknown) => string;
const M = Module as unknown as { _resolveFilename: Resolver };
const prevResolve = M._resolveFilename;
M._resolveFilename = function (this: unknown, request, parent, isMain, options) {
  const from = parent?.filename ?? '';
  if ((from.endsWith(path.join('utils', 'sync', 'syncEngine.ts')) || from.endsWith(path.join('utils', 'sync', 'syncAccess.ts'))) &&
      ['../supabase', '../db', '../idGenerator', 'expo-device'].includes(request)) {
    return fakes;
  }
  return prevResolve.call(this, request, parent, isMain, options);
} as Resolver;

/* eslint-disable @typescript-eslint/no-require-imports */
const contract = require('../utils/sync/contract') as typeof import('../utils/sync/contract');
const engine = require('../utils/sync/syncEngine') as typeof import('../utils/sync/syncEngine');
const access = require('../utils/sync/syncAccess') as typeof import('../utils/sync/syncAccess');
const { server, local } = require('./stubs/sync-fakes') as typeof import('./stubs/sync-fakes');
type DedupLink = import('../utils/sync/contract').DedupLink;

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: unknown): void {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}`, detail ?? '');
  }
}
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function link(id: string, extra: Record<string, unknown> = {}) {
  return { id, url: `https://${id}.test`, title: id, description: '', domain: `${id}.test`, status: 'ok', createdAt: '2026-01-01T00:00:00.000Z', ...extra };
}
const at = (m: number) => new Date(Date.UTC(2026, 8, 20, 0, m)).toISOString();

function resetAll() {
  server.reset();
  local.reset();
  access.clearSyncAccess();
}

async function main() {
  console.log('\ncontract: canonicalKey');
  for (const v of vectors.canonicalKey) check(`${v.in} → ${v.out}`, contract.canonicalKey(v.in) === v.out, contract.canonicalKey(v.in));

  console.log('\ncontract: planDedupe');
  for (const v of vectors.dedupe) {
    const groups = contract.planDedupe(v.links as DedupLink[]);
    const g = groups[0];
    const ok = v.survivor === null
      ? groups.length === 0
      : !!g && g.survivor.id === v.survivor && eq(g.losers.map((l) => l.id), v.losers) && eq(g.changes, v.changes);
    check(v.name, ok, g && { survivor: g.survivor.id, losers: g.losers.map((l) => l.id), changes: g.changes });
  }
  // Order independence: every permutation picks the same survivor.
  const perm = vectors.dedupe[0].links;
  check('survivor is independent of input order',
    contract.planDedupe([...perm].reverse() as DedupLink[])[0].survivor.id === contract.planDedupe(perm as DedupLink[])[0].survivor.id);

  console.log('\ncontract: remoteWins / backoff');
  vectors.remoteWins.forEach((v, i) => check(`remoteWins #${i + 1}`, contract.remoteWins(v.remote as never, v.local as never) === v.wins));
  for (const v of vectors.backoff) check(`backoff(${v.failures}, rand=${v.rand}) = ${v.ms}`, contract.backoffMs(v.failures, () => v.rand) === v.ms);

  console.log('\nengine: first sync, seeding, heartbeat');
  resetAll();
  for (let i = 0; i < 3; i++) local.edit('link', link(`a${i}`), at(1));
  let r = await engine.runSync('user-1');
  check('sync succeeds', r.ok, r);
  check('local links uploaded', server.tables.links.size === 3);
  check('outbox drained', local.outbox.size === 0, [...local.outbox.keys()]);
  check('empty account gets the 4 starter collections', server.tables.collections.size === 4);
  check('starter collections carry the EPOCH edit time',
    [...server.tables.collections.values()].every((c) => c.edited_at === contract.EPOCH));
  check('heartbeat sent', server.calls.heartbeat === 1);
  check('x-device-id set', require('./stubs/sync-fakes').lastDeviceIdHeader === 'device-test');
  const pullsBefore = server.calls.sync_pull;
  await engine.runSync('user-1');
  check('idle cycle is one pull request', server.calls.sync_pull - pullsBefore === 1);
  check('idle cycle skips the heartbeat', server.calls.heartbeat === 1);

  console.log('\nengine: account with collections is not seeded');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  server.put('collections', { id: 'mine', name: 'Mine', createdAt: at(0) }, at(0));
  await engine.runSync('user-1');
  check('only the existing collection', server.tables.collections.size === 1 && local.collections.size === 1);

  console.log('\nengine: partial push failure keeps earlier chunks');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  server.put('collections', { id: 'mine', name: 'Mine', createdAt: at(0) }, at(0));
  for (let i = 0; i < 450; i++) local.edit('link', link(`p${String(i).padStart(3, '0')}`), at(2));
  server.failPushOnCall = 2; // 200 + 200 + 50: fail the second chunk
  r = await engine.runSync('user-1');
  check('cycle reports failure', !r.ok);
  check('first chunk reached the server', server.tables.links.size === 200, server.tables.links.size);
  check('first chunk cleared from the outbox', local.outbox.size === 250, local.outbox.size);
  check('backoff armed after a failure', engine.getRetryDelayMs() >= 15_000);
  server.failPushOnCall = 0;
  r = await engine.runSync('user-1');
  check('retry uploads the rest', r.ok && server.tables.links.size === 450 && local.outbox.size === 0);
  check('backoff cleared after success', engine.getRetryDelayMs() === 0);

  console.log('\nengine: edit made mid-push survives');
  resetAll();
  local.edit('link', link('m1', { title: 'v1' }), at(3));
  server.onPush = (table, call) => {
    if (table === 'links' && call === 1) local.edit('link', link('m1', { title: 'v2' }), at(4));
  };
  await engine.runSync('user-1');
  check('local keeps the newer edit', local.links.get('m1')?.title === 'v2', local.links.get('m1'));
  check('newer edit still queued (or already re-pushed)',
    local.outbox.has('link:m1') || server.tables.links.get('m1')?.data.title === 'v2');
  server.onPush = null;
  await engine.runSync('user-1');
  check('server converges on the newer edit', server.tables.links.get('m1')?.data.title === 'v2');

  console.log('\nengine: LWW on edit time, not upload time');
  resetAll();
  server.put('links', link('w1', { title: 'phone, edited at 10' }), at(10));
  local.links.set('w1', { ...link('w1', { title: 'stale' }), updatedAt: at(1) });
  local.edit('link', link('w1', { title: 'extension, edited at 5, uploaded now' }), at(5));
  await engine.runSync('user-1');
  check('older edit uploaded later loses on the server', server.tables.links.get('w1')?.data.title === 'phone, edited at 10');
  check('device adopts the winner', local.links.get('w1')?.title === 'phone, edited at 10');
  server.put('links', link('w2'), at(20), at(20));
  local.edit('link', link('w2', { title: 'stale undelete' }), at(15));
  await engine.runSync('user-1');
  check('older live edit cannot undelete', server.tables.links.get('w2')?.deleted_at !== null);

  console.log('\nengine: calls during a cycle are queued, not dropped');
  resetAll();
  const p1 = engine.runSync('user-1');
  const r2 = await engine.runSync('user-1');
  check('second call reports queued', r2.ok && r2.reason === 'queued');
  local.edit('link', link('q1'), at(30));
  await p1;
  check('queued call ran an extra cycle that pushed the edit', server.tables.links.has('q1') && server.calls.sync_pull >= 2, { q1: server.tables.links.has('q1'), pulls: server.calls.sync_pull });

  console.log('\ngate: Free account makes no sync requests and no writes');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  server.access = { entitled: false, consented: false };
  for (let i = 0; i < 3; i++) local.edit('link', link(`f${i}`), at(40));
  r = await engine.runSync('user-1');
  check('runSync reports sync-off', !r.ok && r.reason === 'sync-off', r);
  check('state is off', engine.getSyncState() === 'off');
  check('only the access read was sent', eq(server.log, ['rpc:get_sync_access']), server.log);
  check('nothing reached the server', server.tables.links.size === 0 && server.tables.collections.size === 0);
  check('local links untouched and still queued', local.links.size === 3 && local.outbox.size === 3);
  await engine.runSync('user-1');
  await engine.syncNow();
  check('repeat calls reuse the cached answer (no new requests)', server.log.length === 1, server.log);

  console.log('\ngate: Pro without consent does not upload');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  server.access = { entitled: true, consented: false };
  local.edit('link', link('c1'), at(41));
  r = await engine.runSync('user-1');
  check('runSync reports sync-off', !r.ok && r.reason === 'sync-off', r);
  check('no pull, push or heartbeat', server.calls.sync_pull + server.calls.sync_push + server.calls.heartbeat === 0);

  console.log('\ngate: consent uploads the library saved before upgrading');
  r = await engine.enableSync('user-1');
  check('consent recorded', server.calls.accept_sync_consent === 1 && server.access.consented);
  check('sync ran', r.ok, r);
  check('pre-upgrade link uploaded', server.tables.links.has('c1'));

  console.log('\ngate: re-enable after a lapse re-uploads everything');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  local.edit('link', link('l1'), at(42));
  await engine.runSync('user-1'); // Pro + consented: first sync, migrated flag set
  server.tables.links.clear(); // server copy deleted while sync was off
  server.tables.collections.clear();
  local.links.set('l2', { ...link('l2'), updatedAt: at(43) }); // not in the outbox
  server.access = { entitled: true, consented: false };
  access.clearSyncAccess();
  r = await engine.enableSync('user-1');
  check('everything local is uploaded again', r.ok && server.tables.links.has('l1') && server.tables.links.has('l2'), [...server.tables.links.keys()]);

  console.log('\ngate: Pro lapses while the cached answer still says yes');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  await engine.runSync('user-1');
  server.access = { entitled: false, consented: false };
  local.edit('link', link('x1'), at(44));
  r = await engine.runSync('user-1');
  check('server rejection turns sync off', !r.ok && r.reason === 'sync-off', r);
  check('access refreshed to not entitled', access.getSyncAccess()?.entitled === false);
  const before = server.log.length;
  await engine.runSync('user-1');
  check('later calls send no sync requests', server.log.slice(before).every((l) => l === 'rpc:get_sync_access'), server.log.slice(before));
  check('rejected link not stored', !server.tables.links.has('x1'));

  console.log('\nleaving Pro: download, then delete the server copy');
  resetAll();
  await require('@react-native-async-storage/async-storage').clear();
  server.access = { entitled: false, consented: false };
  server.put('collections', { id: 'col', name: 'Col', createdAt: at(0) }, at(0));
  server.put('links', link('s1', { title: 'only on server' }), at(50));
  server.put('links', link('s2', { title: 'server, older' }), at(10));
  local.links.set('s2', { ...link('s2', { title: 'local, newer' }), updatedAt: at(60) });
  const res = await engine.downloadAndDeleteCloudCopy('user-1');
  check('reports what was deleted', res.links === 2 && res.collections === 1, res);
  check('server-only link downloaded first', local.links.get('s1')?.title === 'only on server');
  check('newer local edit kept', local.links.get('s2')?.title === 'local, newer');
  check('collection downloaded', local.collections.has('col'));
  check('server copy gone', server.tables.links.size === 0 && server.tables.collections.size === 0);
  check('no upload happened', server.log.every((l) => !/sync_push|upsert/.test(l)), server.log);
  check('access now shows no cloud data', access.getSyncAccess()?.hasCloudData === false);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
