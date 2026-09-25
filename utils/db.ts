import * as SQLite from 'expo-sqlite';
import type { SQLiteBindValue } from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { Link, Collection } from '../interfaces/interfaces';
import { getDomain } from './urlUtils';
import { getFallbackThumbnail } from './imageValidator';
import { canonicalUrlKey } from './urlCleaner';
import { defaultCollectionRecords, planDedupe, remoteWins } from './sync/contract';
import { getClockSkewMs } from './clockSkew';
import { log, capture, captureDbInit, captureMigration, breadcrumbDedupeMerge } from './sentry';

// Data is scoped per signed-in Supabase user: each user gets their own SQLite
// database file (`linkverse-u-<userId>.db`), while signed-out usage stays on the
// anonymous `linkverse.db`. The first account to sign in claims the anonymous
// links (they're moved into that account's DB), then the anonymous bucket is
// emptied. The active user id is persisted so headless paths (background checks,
// share-intent quicksave) and cold starts open the correct DB.
const DB_NAME = 'linkverse.db'; // anonymous / signed-out database
const DB_ENCRYPTION_KEY = 'db_encryption_key';
const ACTIVE_USER_KEY = 'active_db_user';
const SQLITE_DIR = FileSystem.documentDirectory + 'SQLite/';

const userDbFile = (userId: string | null) => (userId ? `linkverse-u-${userId}.db` : DB_NAME);
const MIGRATION_KEY = 'db_migrated_v1';
const MIGRATION_KEY_V2 = 'db_migrated_v2';
const MIGRATION_KEY_V3 = 'db_migrated_v3';
const MIGRATION_KEY_V4 = 'db_migrated_v4';
const MIGRATION_KEY_V5 = 'db_migrated_v5';
const MIGRATION_KEY_V6 = 'db_migrated_v6';
const MIGRATION_KEY_V7 = 'db_migrated_v7';
const MIGRATION_KEY_V8 = 'db_migrated_v8';
const MIGRATION_KEY_V9 = 'db_migrated_v9';
const MIGRATION_KEY_V10 = 'db_migrated_v10';
const MIGRATION_KEY_V11 = 'db_migrated_v11';
const MIGRATION_KEY_V12 = 'db_migrated_v12';
const MIGRATION_KEY_V13 = 'db_migrated_v13';
const MIGRATION_KEY_V14 = 'db_migrated_v14';
const LEGACY_FILE_URI = FileSystem.documentDirectory + 'links.json';

const MIGRATION_VERSIONS = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13', 'v14'] as const;
const LEGACY_MIGRATION_KEYS: Record<string, string> = {
  v1: MIGRATION_KEY, v2: MIGRATION_KEY_V2, v3: MIGRATION_KEY_V3, v4: MIGRATION_KEY_V4,
  v5: MIGRATION_KEY_V5, v6: MIGRATION_KEY_V6, v7: MIGRATION_KEY_V7, v8: MIGRATION_KEY_V8,
  v9: MIGRATION_KEY_V9, v10: MIGRATION_KEY_V10, v11: MIGRATION_KEY_V11, v12: MIGRATION_KEY_V12,
  v13: MIGRATION_KEY_V13, v14: MIGRATION_KEY_V14,
};

async function isMigrationDone(db: SQLite.SQLiteDatabase, version: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ version: string }>(
    'SELECT version FROM schema_migrations WHERE version = ?', [version]
  );
  return !!row;
}

async function markMigrationDone(db: SQLite.SQLiteDatabase, version: string): Promise<void> {
  await db.runAsync(
    'INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
    [version, new Date().toISOString()]
  );
}

async function seedMigrationsFromLegacy(db: SQLite.SQLiteDatabase): Promise<void> {
  const count = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM schema_migrations');
  if ((count?.c ?? 0) > 0) return;

  const done: string[] = [];
  for (const version of MIGRATION_VERSIONS) {
    const key = LEGACY_MIGRATION_KEYS[version];
    if (await AsyncStorage.getItem(key) === 'true') {
      done.push(version);
    }
  }
  if (done.length === 0) return;

  await db.withTransactionAsync(async () => {
    for (const version of done) {
      await markMigrationDone(db, version);
    }
  });

  for (const key of Object.values(LEGACY_MIGRATION_KEYS)) {
    await AsyncStorage.removeItem(key);
  }
}

let _dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let _initPromise: Promise<boolean> | null = null;

// One-time decommissioning of the old SQLCipher-encrypted local database.
//
// Earlier builds encrypted the local DB file at rest with a key held in the
// device keystore (`DB_ENCRYPTION_KEY`). We no longer encrypt locally — the OS
// sandbox / full-disk encryption is the at-rest boundary now. This helper runs
// before a file is opened plaintext: if it finds a legacy encrypted file it
// exports it to an unencrypted copy (via SQLCipher's `sqlcipher_export`) and
// swaps it in, so no user data is lost. Once every install has migrated,
// `useSQLCipher` in app.json can be turned off to drop the native lib entirely.
const decryptFlag = (fileName: string) => `db_plaintext_${fileName}`;

async function decryptLegacyDbIfNeeded(fileName: string): Promise<void> {
  const flag = decryptFlag(fileName);
  if (await AsyncStorage.getItem(flag).catch(() => null)) return;

  const info = await FileSystem.getInfoAsync(`${SQLITE_DIR}${fileName}`).catch(() => ({ exists: false } as { exists: boolean }));
  if (!info.exists) { await AsyncStorage.setItem(flag, '1').catch(() => {}); return; }

  const oldKey = await SecureStore.getItemAsync(DB_ENCRYPTION_KEY).catch(() => null);
  if (!oldKey) { await AsyncStorage.setItem(flag, '1').catch(() => {}); return; }

  // Already plaintext? A keyless read succeeds only on an unencrypted file.
  try {
    const test = await SQLite.openDatabaseAsync(fileName, {
      useNewConnection: true,
      finalizeUnusedStatementsBeforeClosing: false,
    });
    await test.getFirstAsync('SELECT 1 FROM sqlite_master LIMIT 1');
    await test.closeAsync();
    await AsyncStorage.setItem(flag, '1').catch(() => {});
    return;
  } catch { /* encrypted — fall through and decrypt */ }

  const tmp = `${fileName}.plain`;
  await deleteDbFiles(tmp);
  try {
    const enc = await SQLite.openDatabaseAsync(fileName, {
      useNewConnection: true,
      finalizeUnusedStatementsBeforeClosing: false,
    });
    await enc.execAsync(`PRAGMA key = '${oldKey}'`);
    const tmpPath = `${SQLITE_DIR}${tmp}`.replace(/^file:\/\//, '');
    await enc.execAsync(`ATTACH DATABASE '${tmpPath}' AS plaintext KEY ''`);
    await enc.execAsync(`SELECT sqlcipher_export('plaintext')`);
    await enc.execAsync(`DETACH DATABASE plaintext`);
    await enc.closeAsync();

    // Swap the plaintext copy in for the encrypted original.
    await deleteDbFiles(fileName);
    await FileSystem.moveAsync({
      from: `${SQLITE_DIR}${tmp}`,
      to: `${SQLITE_DIR}${fileName}`,
    });
    await AsyncStorage.setItem(flag, '1').catch(() => {});
  } catch (err) {
    // Leave the encrypted original intact and retry on the next launch.
    await deleteDbFiles(tmp).catch(() => {});
    captureMigration(err, `decrypt:${fileName}`);
  }
}

// The active user id (null = anonymous), cached after the first read from
// AsyncStorage so getDb() — and every consumer behind it — stays in sync.
let _activeUserId: string | null = null;
let _activeResolved = false;
let _switching: Promise<void> | null = null;

async function resolveActiveUser(): Promise<string | null> {
  if (_activeResolved) return _activeUserId;
  try {
    _activeUserId = (await AsyncStorage.getItem(ACTIVE_USER_KEY)) || null;
  } catch {
    _activeUserId = null;
  }
  _activeResolved = true;
  return _activeUserId;
}

/**
 * Open a database file (plaintext; see decryptLegacyDbIfNeeded for the one-time
 * conversion of older SQLCipher-encrypted files).
 *
 * Two options guard against the native double-free ("Scudo ERROR: invalid chunk
 * state when deallocating") that crashes the app inside closeAsync() on sign-in:
 *
 * - `finalizeUnusedStatementsBeforeClosing: false` — the actual fix. By default
 *   (true) expo-sqlite runs a finalize pass over cached statements when the
 *   connection closes, and a bug there double-frees an already-finalized
 *   statement (the crashing `sqlite3_close → exsqlite3_finalize` frame). We only
 *   use execAsync/runAsync/getAllAsync, which each finalize their own statement
 *   immediately, so this cleanup pass has nothing legitimate to do — skipping it
 *   avoids the buggy path with no statement leak.
 * - `useNewConnection: true` — each handle gets its own private `sqlite3*` rather
 *   than expo-sqlite's per-name shared/cached connection, so closing one handle
 *   can never free a connection another handle still references (the anonymous
 *   DB is opened both at boot and in mergeAnonymousIntoUser).
 */
async function openDb(fileName: string): Promise<SQLite.SQLiteDatabase> {
  // Convert any legacy SQLCipher-encrypted file to plaintext before opening.
  await decryptLegacyDbIfNeeded(fileName);
  return SQLite.openDatabaseAsync(fileName, {
    useNewConnection: true,
    finalizeUnusedStatementsBeforeClosing: false,
  });
}

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!_dbPromise) {
    _dbPromise = (async () => {
      const userId = await resolveActiveUser();
      return openDb(userDbFile(userId));
    })();
  }
  return _dbPromise;
}

// --- Query gate ------------------------------------------------------------
// Guards against expo-sqlite's native crash (Scudo "invalid chunk state when
// deallocating") that fires when setActiveDbUser() calls closeAsync() on a
// handle while a query is still running on it — the classic trigger being a
// screen querying the anonymous DB at the exact moment sign-in switches buckets.
//
// Every public query runs inside withDb(): it waits out any in-progress user
// switch, then marks itself in-flight. setActiveDbUser() raises the gate (so
// new queries park) and waits for in-flight queries to drain to zero before it
// closes the old handle. No close ever overlaps a live query.
let _opsInFlight = 0;
let _switchGate: Promise<void> | null = null; // non-null ⇒ queries are paused

async function withDb<T>(fn: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  // Park while a bucket switch is mid-flight. The increment below is in the
  // same synchronous tick as exiting this loop, so a switch can't slip in
  // between "gate is clear" and "I'm counted as in-flight".
  while (_switchGate) {
    try { await _switchGate; } catch { /* ignore */ }
  }
  _opsInFlight++;
  try {
    const db = await getDb();
    return await fn(db);
  } finally {
    _opsInFlight--;
  }
}

async function deleteDbFiles(fileName: string): Promise<void> {
  for (const suffix of ['', '-wal', '-shm']) {
    await FileSystem.deleteAsync(`${SQLITE_DIR}${fileName}${suffix}`, { idempotent: true }).catch(() => {});
  }
}

/**
 * Merge anonymous (signed-out) links + collections into the active user's DB.
 *
 * Runs on EVERY sign-in (not just the first): any links saved while signed out
 * are folded into the account, then the anonymous bucket is emptied so they
 * can't reappear on logout or leak to a different account. Idempotent — an
 * empty/absent anonymous DB is a no-op.
 *
 * Must run AFTER the user DB is migrated (so its schema exists). Uses ATTACH +
 * INSERT…SELECT for a true row-level merge, so it works even when the account
 * already has its own data (the old file-copy approach only worked once, when
 * the user DB didn't yet exist — that's the bug this replaces).
 */
async function mergeAnonymousIntoUser(): Promise<void> {
  try {
    const anonInfo = await FileSystem.getInfoAsync(`${SQLITE_DIR}${DB_NAME}`);
    if (!anonInfo.exists) return;

    // Fold the anon WAL into its main file so an ATTACH sees every row.
    try {
      const anon = await openDb(DB_NAME);
      try { await anon.execAsync('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* ignore */ }
      await anon.closeAsync();
    } catch { /* ignore */ }

    const db = await getDb(); // active, migrated user DB
    const anonPath = `${SQLITE_DIR}${DB_NAME}`.replace(/^file:\/\//, '');

    let mergedLinks = false;
    try {
      await db.execAsync(`ATTACH DATABASE '${anonPath}' AS anon`);
      // Explicit column lists (never SELECT *) so the merge matches columns by
      // NAME, not position. Both DBs are migrated by the same build before this
      // runs, so a positional copy is correct today — but `author` lives in both
      // the base CREATE and a v3 ALTER, so an old DB and a fresh one can hold the
      // same columns in different physical order. Naming them keeps a future
      // base-schema reorder from silently writing values into the wrong columns.
      // If anon lacks a listed column (interrupted migration) the statement
      // throws and the outer catch leaves anon intact to retry.
      const COLLECTION_COLS = 'id, name, color, sort_order, created_at, updated_at, deleted_at';
      const LINK_COLS = [
        'id', 'url', 'original_url', 'status', 'title', 'description', 'domain',
        'platform', 'platform_icon', 'image', 'favicon', 'created_at', 'pinned',
        'state', 'tags', 'author', 'last_checked_at', 'ignored', 'collection_id',
        'resurface_enabled', 'resurface_interval_idx', 'last_surfaced_at',
        'next_resurface_at', 'reminder_choice', 'read_at', 'skip_resurface',
        'notification_id', 'error_detail', 'was_http', 'updated_at', 'deleted_at',
        'image_expires_at',
      ].join(', ');
      // Collections first (links reference collection_id), best-effort.
      let newCollectionIds: string[] = [];
      try {
        newCollectionIds = (await db.getAllAsync<{ id: string }>(
          'SELECT id FROM anon.collections WHERE id NOT IN (SELECT id FROM main.collections)'
        )).map((r) => r.id);
        await db.execAsync(
          `INSERT OR IGNORE INTO collections (${COLLECTION_COLS}) SELECT ${COLLECTION_COLS} FROM anon.collections`
        );
      } catch { /* anon may predate collections table */ }
      // Links: skip any URL the account already has, so a re-saved URL doesn't
      // become a duplicate (id collisions are handled by INSERT OR IGNORE).
      const newLinkIds = (await db.getAllAsync<{ id: string }>(
        'SELECT id FROM anon.links WHERE url NOT IN (SELECT url FROM main.links) AND id NOT IN (SELECT id FROM main.links)'
      )).map((r) => r.id);
      await db.execAsync(
        `INSERT OR IGNORE INTO links (${LINK_COLS}) SELECT ${LINK_COLS} FROM anon.links WHERE url NOT IN (SELECT url FROM main.links)`
      );
      // The merged rows are local edits the account has never seen: queue them
      // for upload (seedOutboxFromLocal only runs on a user's first sync), then
      // give them url_keys via the dedupe pass.
      for (const id of newCollectionIds) await enqueueOutbox(db, 'collection', id);
      for (const id of newLinkIds) await enqueueOutbox(db, 'link', id);
      await dedupeLinksInDb(db);
      mergedLinks = true;
    } catch (err) {
      console.warn('[Linkverse] anon merge failed:', err);
    } finally {
      try { await db.execAsync('DETACH DATABASE anon'); } catch { /* ignore */ }
    }

    // Only empty the anonymous bucket once its links are safely in the account.
    if (mergedLinks) {
      await deleteDbFiles(DB_NAME);
    }
  } catch (err) {
    // Best-effort — never block sign-in on a merge failure.
    console.warn('[Linkverse] mergeAnonymousIntoUser failed:', err);
  }
}

/**
 * Make the given user's database active (null = anonymous). Closes the current
 * handle, resets the init/connection singletons, runs the one-time anonymous
 * claim, migrates the new DB, and signals screens to reload. Serialized so a
 * switch racing a headless task can't tear down a DB mid-open.
 */
export function setActiveDbUser(userId: string | null): Promise<void> {
  const run = async () => {
    try {
      await resolveActiveUser();
      if (_activeUserId === userId) return;

      // Let any in-flight init (e.g. the boot initDb on the anonymous DB) finish
      // before closing the handle, so we never close a DB mid-migration.
      if (_initPromise) { try { await _initPromise; } catch { /* ignore */ } }

      // Raise the gate: new withDb() queries park here, and we wait for any
      // already-running queries to finish so closeAsync() can't free a handle
      // out from under a live statement (the native double-free crash).
      let releaseGate!: () => void;
      _switchGate = new Promise<void>(resolve => { releaseGate = resolve; });
      try {
        while (_opsInFlight > 0) {
          await new Promise<void>(resolve => setTimeout(resolve, 5));
        }

        if (_dbPromise) {
          try { const db = await _dbPromise; await db.closeAsync(); } catch { /* ignore */ }
        }
        _dbPromise = null;
        _initPromise = null;

        _activeUserId = userId;
        _activeResolved = true;
        try {
          if (userId) await AsyncStorage.setItem(ACTIVE_USER_KEY, userId);
          else await AsyncStorage.removeItem(ACTIVE_USER_KEY);
        } catch { /* ignore */ }

        // Migrate the user DB first, then fold in any anonymous links. Merge
        // needs the user schema to exist, and runs on every sign-in.
        await initDb();
        if (userId) await mergeAnonymousIntoUser();

        DeviceEventEmitter.emit('db:switched');
      } finally {
        // Drop the gate and let parked queries through to the new handle.
        _switchGate = null;
        releaseGate();
      }
    } catch (err) {
      console.warn('[Linkverse] setActiveDbUser failed:', err);
    }
  };

  _switching = (_switching ?? Promise.resolve()).then(run, run);
  return _switching;
}

export async function waitForDb(): Promise<void> {
  if (_initPromise) {
    await _initPromise;
  } else {
    await getDb();
  }
}

export async function initDb(): Promise<boolean> {
  if (_initPromise) {
    return _initPromise;
  }
  _initPromise = (async () => {
  try {
  const db = await getDb();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY NOT NULL,
      url TEXT NOT NULL,
      original_url TEXT,
      status TEXT NOT NULL DEFAULT 'unknown',
      title TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      domain TEXT NOT NULL DEFAULT '',
      platform TEXT,
      platform_icon TEXT,
      image TEXT,
      favicon TEXT,
      created_at TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT 'unread',
      tags TEXT NOT NULL DEFAULT '[]',
      author TEXT
    );
  `);

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  // Outbox of locally-originated changes pending upload to the cloud. Populated
  // by every local mutation; drained by the sync engine after a successful push.
  // Remote-applied changes (applyRemoteLink/applyRemoteCollection) deliberately
  // do NOT enqueue here, so pulled rows are never echoed back.
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_outbox (
      id   TEXT NOT NULL,
      kind TEXT NOT NULL,
      PRIMARY KEY (id, kind)
    );
  `);

  await seedMigrationsFromLegacy(db);

  await runMigration(db);
  await runMigrationV2(db);
  await runMigrationV3(db);
  await runMigrationV4(db);
  await runMigrationV5(db);
  await runMigrationV6(db);
  await runMigrationV7(db);
  const justRanV8 = await runMigrationV8(db);
  await runMigrationV9(db);
  await runMigrationV10(db);
  await runMigrationV11(db);
  await runMigrationV12(db);
  await runMigrationV13(db);
  await runMigrationV14(db);
  await runMigrationV15(db);
  await runMigrationV16(db);
  await runMigrationV17(db);
  await runMigrationV18(db);
  await runMigrationV19(db);
  await runMigrationV20(db);
  await runMigrationV21(db);

  await verifySchemaHealth(db);

  pruneMetadataCache().catch(() => {});
  reapTombstones().catch(() => {});

  return justRanV8;
  } catch (err) {
    captureDbInit(err);
    throw err;
  }
  })();
  return _initPromise;
}

async function runMigration(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v1')) return;

  try {
    const info = await FileSystem.getInfoAsync(LEGACY_FILE_URI);
    if (!info.exists) {
      await markMigrationDone(db, 'v1');
      return;
    }
    const raw = await FileSystem.readAsStringAsync(LEGACY_FILE_URI);
    const links: Link[] = JSON.parse(raw);
    await db.withTransactionAsync(async () => {
      for (const link of links) {
        await db.runAsync(
          `INSERT OR IGNORE INTO links
            (id, url, original_url, status, title, description, domain,
             platform, platform_icon, image, favicon, created_at, pinned, state, tags)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            link.id,
            link.url,
            link.originalUrl ?? null,
            link.status ?? 'unknown',
            link.title ?? '',
            link.description ?? '',
            link.domain ?? '',
            link.platform ?? null,
            null,
            link.image ?? null,
            link.favicon ?? null,
            link.createdAt,
            link.pinned ? 1 : 0,
            link.state ?? 'unread',
            JSON.stringify(link.tags ?? []),
          ]
        );
      }
      await markMigrationDone(db, 'v1');
    });
  } catch (err) {
    // Legacy import failed — not marked; will retry next launch
    captureMigration(err, 'v1');
  }
}

async function runMigrationV2(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v2')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN last_checked_at TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v2');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v2');
  }
}

async function runMigrationV3(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v3')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN author TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v3');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v3');
  }
}

async function runMigrationV4(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v4')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN ignored INTEGER NOT NULL DEFAULT 0;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v4');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v4');
  }
}

async function runMigrationV5(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v5')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS collections (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            color TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
          );
        `);
      } catch {
        // Table already exists — safe to ignore
      }
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN collection_id TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v5');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v5');
  }
}

async function runMigrationV6(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v6')) return;
  try {
    await db.withTransactionAsync(async () => {
      // Only the anonymous DB seeds here. A signed-in account seeds after its
      // first successful pull (seedDefaultCollectionsIfEmpty), so a device that
      // joins an existing account doesn't push starter collections over it.
      if (_activeUserId === null) {
        const count = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM collections');
        if ((count?.c ?? 0) === 0) {
          for (const d of defaultCollectionRecords()) {
            await db.runAsync(
              'INSERT OR IGNORE INTO collections (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
              [d.id, d.name, d.color, d.sortOrder, d.createdAt]
            );
          }
        }
      }
      await markMigrationDone(db, 'v6');
    });
  } catch (err) {
    // Seeding failure is non-fatal — will retry next launch
    captureMigration(err, 'v6');
  }
}

async function runMigrationV7(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v7')) return;
  const columns = [
    'ALTER TABLE links ADD COLUMN resurface_enabled INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE links ADD COLUMN resurface_interval_idx INTEGER NOT NULL DEFAULT -1',
    'ALTER TABLE links ADD COLUMN last_surfaced_at TEXT',
    'ALTER TABLE links ADD COLUMN next_resurface_at TEXT',
    'ALTER TABLE links ADD COLUMN reminder_choice TEXT',
    'ALTER TABLE links ADD COLUMN read_at TEXT',
    'ALTER TABLE links ADD COLUMN skip_resurface INTEGER NOT NULL DEFAULT 0',
  ];
  try {
    await db.withTransactionAsync(async () => {
      for (const sql of columns) {
        try {
          await db.execAsync(sql);
        } catch {
          // Column already exists — safe to ignore
        }
      }
      await markMigrationDone(db, 'v7');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v7');
  }
}

async function runMigrationV8(db: SQLite.SQLiteDatabase): Promise<boolean> {
  if (await isMigrationDone(db, 'v8')) return false;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN notification_id TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v8');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v8');
    return false;
  }
  return true;
}

async function runMigrationV9(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v9')) return;

  try {
    await db.execAsync(`
      CREATE VIRTUAL TABLE IF NOT EXISTS links_fts USING fts5(
        title,
        content='links',
        content_rowid='rowid',
        tokenize='unicode61 remove_diacritics 1'
      )
    `);

    await db.execAsync(`
      INSERT INTO links_fts(rowid, title)
      SELECT rowid, title FROM links
      WHERE rowid NOT IN (SELECT rowid FROM links_fts)
    `);

    await db.execAsync(`
      CREATE TRIGGER IF NOT EXISTS links_fts_insert AFTER INSERT ON links
      BEGIN
        INSERT INTO links_fts(rowid, title) VALUES (new.rowid, new.title);
      END
    `);

    await db.execAsync(`
      CREATE TRIGGER IF NOT EXISTS links_fts_delete AFTER DELETE ON links
      BEGIN
        DELETE FROM links_fts WHERE rowid = old.rowid;
      END
    `);

    await db.execAsync(`
      CREATE TRIGGER IF NOT EXISTS links_fts_update AFTER UPDATE ON links
      BEGIN
        UPDATE links_fts SET title = new.title WHERE rowid = old.rowid;
      END
    `);
  } catch {
    // FTS5 not supported — graceful fallback
  }

  await markMigrationDone(db, 'v9');
}

async function runMigrationV10(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v10')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN error_detail TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v10');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v10');
  }
}

async function runMigrationV11(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v11')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS metadata_cache (
            url_hash TEXT PRIMARY KEY,
            url      TEXT NOT NULL,
            data     TEXT NOT NULL,
            cached_at  INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
          );
        `);
      } catch {
        // Table already exists — safe to ignore
      }
      try {
        await db.execAsync(
          'CREATE INDEX IF NOT EXISTS idx_metadata_cache_expires ON metadata_cache(expires_at);'
        );
      } catch {
        // Index already exists — safe to ignore
      }
      await markMigrationDone(db, 'v11');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v11');
  }
}

async function runMigrationV12(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v12')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('DROP INDEX IF EXISTS idx_metadata_cache_expires;');
      } catch {
        // Index already absent — safe to ignore
      }
      try {
        await db.execAsync('DROP TABLE IF EXISTS metadata_cache;');
      } catch {
        // Table already absent — safe to ignore
      }
      await markMigrationDone(db, 'v12');
    });
  } catch (err) {
    // Migration record not inserted — will retry next launch
    captureMigration(err, 'v12');
  }
}

async function runMigrationV13(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v13')) return;
  try {
    await db.withTransactionAsync(async () => {
      const rows = await db.getAllAsync<{ domain: string }>(
        "SELECT DISTINCT domain FROM links WHERE domain IS NOT NULL AND domain != '';"
      );
      for (const row of rows) {
        const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(row.domain)}&sz=128`;
        await db.runAsync(
          'UPDATE links SET favicon = ? WHERE domain = ?;',
          [favicon, row.domain]
        );
      }
      await markMigrationDone(db, 'v13');
    });
  } catch (err) {
    captureMigration(err, 'v13');
  }
}

async function runMigrationV14(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v14')) return;
  try {
    await db.withTransactionAsync(async () => {
      const rows = await db.getAllAsync<{ id: string; url: string; domain: string | null }>(
        'SELECT id, url, domain FROM links;'
      );
      for (const row of rows) {
        const newDomain = getDomain(row.url);
        if (!newDomain || newDomain === row.domain) continue;
        const newFavicon = getFallbackThumbnail(newDomain);
        await db.runAsync(
          'UPDATE links SET domain = ?, favicon = ? WHERE id = ?;',
          newDomain,
          newFavicon,
          row.id
        );
      }
      await markMigrationDone(db, 'v14');
    });
  } catch (err) {
    captureMigration(err, 'v14');
  }
}

async function runMigrationV15(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v15')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN was_http INTEGER NOT NULL DEFAULT 0;');
      } catch {
        // Column already exists — safe to ignore
      }
      await db.execAsync(
        `UPDATE links SET was_http = 1 WHERE url LIKE 'http://%' AND was_http = 0;`
      );
      await db.execAsync(
        `UPDATE links SET url = 'https://' || substr(url, 8) WHERE url LIKE 'http://%';`
      );
      await markMigrationDone(db, 'v15');
    });
  } catch (err) {
    captureMigration(err, 'v15');
  }
}

// Cross-device sync metadata: updated_at (LWW key) + deleted_at (soft-delete
// tombstone) on both syncable tables. Existing rows backfill updated_at from
// created_at; an index supports the delta-pull query (updated_at > cursor).
async function runMigrationV16(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v16')) return;
  try {
    await db.withTransactionAsync(async () => {
      for (const table of ['links', 'collections'] as const) {
        try {
          await db.execAsync(`ALTER TABLE ${table} ADD COLUMN updated_at TEXT;`);
        } catch {
          // Column already exists — safe to ignore
        }
        try {
          await db.execAsync(`ALTER TABLE ${table} ADD COLUMN deleted_at TEXT;`);
        } catch {
          // Column already exists — safe to ignore
        }
        await db.execAsync(`UPDATE ${table} SET updated_at = created_at WHERE updated_at IS NULL;`);
        await db.execAsync(`CREATE INDEX IF NOT EXISTS ${table}_updated_at_idx ON ${table}(updated_at);`);
      }
      await markMigrationDone(db, 'v16');
    });
  } catch (err) {
    captureMigration(err, 'v16');
  }
}

// Reinstates the table v12 dropped. v10 built it, but nothing read it at the
// time (linkPreview.ts's cache was in-memory only), so v12 dropped it as
// unused — the drop was never about a problem with the table shape itself.
// Same shape as v10: utils/cache.ts's PersistentTTLCache now reads/writes it.
async function runMigrationV17(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v17')) return;
  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS metadata_cache (
          url_hash TEXT PRIMARY KEY,
          url      TEXT NOT NULL,
          data     TEXT NOT NULL,
          cached_at  INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        );
      `);
      await db.execAsync(
        'CREATE INDEX IF NOT EXISTS idx_metadata_cache_expires ON metadata_cache(expires_at);'
      );
      await markMigrationDone(db, 'v17');
    });
  } catch (err) {
    captureMigration(err, 'v17');
  }
}

const METADATA_CACHE_MAX_ENTRIES = 2000;

export async function getMetadataCache(urlHash: string): Promise<string | null> {
  return withDb(async (db) => {
    const row = await db.getFirstAsync<{ data: string }>(
      'SELECT data FROM metadata_cache WHERE url_hash = ? AND expires_at > ?',
      [urlHash, Date.now()]
    );
    return row?.data ?? null;
  }).catch((err) => {
    capture(err, { domain: 'metadata-cache-read' });
    return null;
  });
}

export async function setMetadataCache(urlHash: string, url: string, data: string, ttlMs: number): Promise<void> {
  return withDb(async (db) => {
    const now = Date.now();
    await db.runAsync(
      'INSERT OR REPLACE INTO metadata_cache (url_hash, url, data, cached_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      [urlHash, url, data, now, now + ttlMs]
    );
  }).catch((err) => {
    capture(err, { domain: 'metadata-cache-write' });
  });
}

/** Reaps expired + over-capacity rows. Called once on app start (initDb),
 * not per read — a per-read reap would turn every cache lookup into two
 * queries for no benefit, since a stale row is already invisible to
 * getMetadataCache's own `expires_at > ?` filter. */
export async function pruneMetadataCache(): Promise<void> {
  return withDb(async (db) => {
    await db.runAsync('DELETE FROM metadata_cache WHERE expires_at <= ?', [Date.now()]);
    await db.runAsync(
      `DELETE FROM metadata_cache WHERE url_hash NOT IN (
        SELECT url_hash FROM metadata_cache ORDER BY cached_at DESC LIMIT ?
      )`,
      [METADATA_CACHE_MAX_ENTRIES]
    );
  }).catch((err) => {
    capture(err, { domain: 'metadata-cache-prune' });
  });
}

const TOMBSTONE_REAP_HORIZON_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

/**
 * Hard-deletes soft-deleted rows (deleted_at set) older than the reap
 * horizon — otherwise they accumulate forever, bloating every
 * `WHERE deleted_at IS NULL` scan and every sync pull page (plan §8.6).
 *
 * Only reaps a row once it's no longer in sync_outbox for that id — i.e.
 * its delete has actually been uploaded. A tombstone still pending upload
 * (device offline a long time) must survive until it's pushed, or the
 * delete is lost. This is purely a local storage/query-perf trim: it
 * doesn't touch the server row, so another device that hasn't pulled this
 * delete yet still gets it normally from the server on its next sync — a
 * separate server-side job (not this function) reaps rows there on its own,
 * longer horizon.
 */
export async function reapTombstones(): Promise<void> {
  return withDb(async (db) => {
    const cutoff = new Date(Date.now() - TOMBSTONE_REAP_HORIZON_MS).toISOString();
    await db.runAsync(
      `DELETE FROM links WHERE deleted_at IS NOT NULL AND deleted_at < ?
         AND id NOT IN (SELECT id FROM sync_outbox WHERE kind = 'link')`,
      [cutoff]
    );
    await db.runAsync(
      `DELETE FROM collections WHERE deleted_at IS NOT NULL AND deleted_at < ?
         AND id NOT IN (SELECT id FROM sync_outbox WHERE kind = 'collection')`,
      [cutoff]
    );
  }).catch((err) => {
    capture(err, { domain: 'tombstone-reap' });
  });
}

// Everything that scans `links` beyond the sync-cursor query (getLinks'
// unbounded ORDER BY created_at, the duplicate check on url/original_url,
// collection filtering, the dead-links screen) was doing a full table scan.
// Additive, matches the v16 pattern: CREATE INDEX IF NOT EXISTS, safe to
// re-run, no data changes.
async function runMigrationV18(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v18')) return;
  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_created_at_idx ON links(created_at DESC);');
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_url_idx ON links(url);');
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_original_url_idx ON links(original_url);');
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_collection_id_idx ON links(collection_id);');
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_deleted_at_idx ON links(deleted_at);');
      // Partial: `state` is only ever filtered alongside a specific value
      // (unread/archived/etc) on a small fraction of rows at a time — a
      // partial index per commonly-queried state would need call-site
      // knowledge this migration doesn't have, so index the column itself
      // and let SQLite's query planner use it as a normal (non-partial)
      // index; still far better than the full scan it replaces.
      await db.execAsync('CREATE INDEX IF NOT EXISTS links_state_idx ON links(state);');
      await markMigrationDone(db, 'v18');
    });
  } catch (err) {
    captureMigration(err, 'v18');
  }
}

/**
 * Fixes two bugs in the v9 FTS5 setup, and widens it to match what
 * search.tsx's JS filter actually searched (title, url, domain, tags — NOT
 * description, which the plan's own note assumed but the real filter never
 * touched):
 *
 * 1. `links_fts` is `content='links'` (external content — the index doesn't
 *    store the text itself, only tokenized references into `links`). FTS5
 *    external-content tables require the special
 *    `INSERT INTO links_fts(links_fts, ...) VALUES('delete', ...)` form to
 *    remove/update an entry; a plain `DELETE FROM links_fts` or
 *    `UPDATE links_fts SET` (what v9 shipped) silently corrupts the index
 *    instead of erroring — a deleted link keeps matching searches, and a
 *    renamed link keeps matching its old title.
 * 2. FTS5 virtual tables can't ALTER TABLE to add a column, so widening
 *    requires dropping and recreating both the table and its triggers.
 *
 * A full rebuild (INSERT INTO links_fts(links_fts) VALUES('rebuild') is
 * unnecessary here since the table is recreated from scratch and refilled
 * from `links` directly below — equivalent to a rebuild, in one step.
 */
async function runMigrationV19(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v19')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('DROP TRIGGER IF EXISTS links_fts_insert;');
        await db.execAsync('DROP TRIGGER IF EXISTS links_fts_delete;');
        await db.execAsync('DROP TRIGGER IF EXISTS links_fts_update;');
        await db.execAsync('DROP TABLE IF EXISTS links_fts;');

        await db.execAsync(`
          CREATE VIRTUAL TABLE links_fts USING fts5(
            title, url, domain, tags,
            content='links',
            content_rowid='rowid',
            tokenize='unicode61 remove_diacritics 1'
          )
        `);

        await db.execAsync(`
          INSERT INTO links_fts(rowid, title, url, domain, tags)
          SELECT rowid, title, url, domain, tags FROM links
        `);

        await db.execAsync(`
          CREATE TRIGGER links_fts_insert AFTER INSERT ON links
          BEGIN
            INSERT INTO links_fts(rowid, title, url, domain, tags)
            VALUES (new.rowid, new.title, new.url, new.domain, new.tags);
          END
        `);

        await db.execAsync(`
          CREATE TRIGGER links_fts_delete AFTER DELETE ON links
          BEGIN
            INSERT INTO links_fts(links_fts, rowid, title, url, domain, tags)
            VALUES ('delete', old.rowid, old.title, old.url, old.domain, old.tags);
          END
        `);

        await db.execAsync(`
          CREATE TRIGGER links_fts_update AFTER UPDATE ON links
          BEGIN
            INSERT INTO links_fts(links_fts, rowid, title, url, domain, tags)
            VALUES ('delete', old.rowid, old.title, old.url, old.domain, old.tags);
            INSERT INTO links_fts(rowid, title, url, domain, tags)
            VALUES (new.rowid, new.title, new.url, new.domain, new.tags);
          END
        `);
      } catch {
        // FTS5 not supported on this build — same graceful fallback as v9;
        // searchLinks() already has a LIKE-based fallback path.
      }
      await markMigrationDone(db, 'v19');
    });
  } catch (err) {
    captureMigration(err, 'v19');
  }
}

/**
 * The riskiest migration in the plan (§7.2). Adds `url_key` (the
 * canonicalized url — §4.4) and a UNIQUE index on it scoped to active rows
 * (`WHERE deleted_at IS NULL`), so duplicate prevention becomes structural
 * (a real constraint) instead of advisory (the racy SELECT-then-INSERT
 * saveLinkWithDuplicateCheck used to do — see its own comment).
 *
 * The backfill will find pre-existing duplicates, and creating the index
 * would fail on them — so duplicates must be resolved FIRST. Reuses
 * dedupeLinksByUrl() (plan §8.1's merge-not-discard logic) rather than the
 * old lexicographic-min rule; deduping first (before url_key exists) rather
 * than backfilling url_key first and then hunting for collisions is simpler
 * and reaches the same end state, since dedupeLinksByUrl() already computes
 * canonical keys independently. Everything below runs inside ONE
 * transaction: a crash or process kill mid-migration must leave the schema
 * exactly as it was, not partially migrated — dedupeLinksByUrl() itself
 * doesn't open a nested transaction, so its writes fold into this one.
 */
async function runMigrationV20(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v20')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN url_key TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }

      await dedupeLinksInDb(db);

      const rows = await db.getAllAsync<{ id: string; url: string }>(
        'SELECT id, url FROM links WHERE deleted_at IS NULL'
      );
      for (const row of rows) {
        await db.runAsync('UPDATE links SET url_key = ? WHERE id = ?', [canonicalUrlKey(row.url), row.id]);
      }

      // Safe now — the dedupe pass above guarantees no two active rows
      // share a canonical url/original_url key, so no two active rows can
      // share url_key either.
      await db.execAsync(
        'CREATE UNIQUE INDEX IF NOT EXISTS links_url_key_active_idx ON links(url_key) WHERE deleted_at IS NULL;'
      );

      await markMigrationDone(db, 'v20');
    });
  } catch (err) {
    // Whole migration rolled back — retries next launch rather than
    // bricking the app on a half-migrated schema.
    captureMigration(err, 'v20');
  }
}

// Persists the expiry of a signed preview-image URL (Instagram/fbcdn `oe`,
// CloudFront/S3 `Expires`), computed once at save/refresh time by
// utils/imageExpiry.ts, so utils/refreshLinkImage.ts doesn't have to
// re-parse `image` on every check just to know a row is stale.
async function runMigrationV21(db: SQLite.SQLiteDatabase): Promise<void> {
  if (await isMigrationDone(db, 'v21')) return;
  try {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE links ADD COLUMN image_expires_at TEXT;');
      } catch {
        // Column already exists — safe to ignore
      }
      await markMigrationDone(db, 'v21');
    });
  } catch (err) {
    captureMigration(err, 'v21');
  }
}

async function verifySchemaHealth(db: SQLite.SQLiteDatabase): Promise<void> {
  try {
    const expectedLinksColumns = [
      'id', 'url', 'title', 'description', 'domain', 'created_at',
      'pinned', 'state', 'tags', 'ignored', 'collection_id',
      'resurface_enabled', 'next_resurface_at', 'error_detail',
    ];
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(links);');
    const colNames = new Set(cols.map(c => c.name));
    const missing = expectedLinksColumns.filter(c => !colNames.has(c));
    if (missing.length > 0) {
      capture(new Error(`schema health check: missing columns on links: ${missing.join(', ')}`), { domain: 'db-init' });
    }

    const collectionsCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(collections);');
    const collectionsColNames = new Set(collectionsCols.map(c => c.name));
    const missingCollections = ['id', 'name', 'sort_order', 'created_at'].filter(c => !collectionsColNames.has(c));
    if (missingCollections.length > 0) {
      capture(new Error(`schema health check: missing columns on collections: ${missingCollections.join(', ')}`), { domain: 'db-init' });
    }
  } catch {
    // Health check is non-fatal
  }
}

function rowToLink(row: Record<string, unknown>): Link {
  return {
    id: row.id as string,
    url: row.url as string,
    originalUrl: (row.original_url as string) ?? undefined,
    status: (row.status as Link['status']) ?? 'unknown',
    title: row.title as string,
    description: row.description as string,
    domain: row.domain as string,
    platform: (row.platform as string) ?? undefined,
    image: (row.image as string) ?? undefined,
    imageExpiresAt: (row.image_expires_at as string) ?? undefined,
    favicon: (row.favicon as string) ?? undefined,
    createdAt: row.created_at as string,
    lastCheckedAt: (row.last_checked_at as string) ?? undefined,
    pinned: row.pinned === 1,
    state: (row.state as Link['state']) ?? 'unread',
    tags: JSON.parse((row.tags as string) ?? '[]'),
    author: (row.author as string) ?? undefined,
    ignored: row.ignored === 1,
    collectionId: (row.collection_id as string) ?? undefined,
    resurfaceEnabled: row.resurface_enabled === 1,
    resurfaceIntervalIdx: row.resurface_interval_idx as number,
    lastSurfacedAt: (row.last_surfaced_at as string) ?? undefined,
    nextResurfaceAt: (row.next_resurface_at as string) ?? undefined,
    reminderChoice: (row.reminder_choice as Link['reminderChoice']) ?? undefined,
    readAt: (row.read_at as string) ?? undefined,
    skipResurface: row.skip_resurface === 1,
    notificationId: (row.notification_id as string) ?? undefined,
    errorDetail: (row.error_detail as Link['errorDetail']) ?? undefined,
    updatedAt: (row.updated_at as string) ?? (row.created_at as string),
    deletedAt: (row.deleted_at as string) ?? undefined,
  };
}

// Corrected by the measured device/server clock skew (plan §8.5) so a
// device with a wrong system clock doesn't always win or always lose LWW
// sync conflicts. See utils/clockSkew.ts.
const nowIso = () => new Date(Date.now() + getClockSkewMs()).toISOString();

// After a local mutation is queued, we want to push it to Supabase promptly
// instead of waiting for the next foreground/interval sync. db.ts must NOT
// import the sync engine (that would be a circular import), so the sync layer
// registers its pusher here and we call it debounced.
let outboxPushHandler: (() => void) | null = null;
let outboxPushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Register the function that pushes the outbox to the server. Called once by
 * the sync layer (SyncProvider). Passing null unregisters (e.g. on sign-out).
 */
export function setOutboxPushHandler(fn: (() => void) | null): void {
  outboxPushHandler = fn;
}

/**
 * Schedule a debounced push. Coalesces bursts (e.g. a multi-link delete) into
 * a single sync ~800ms later. Only fires for genuine local edits — remote rows
 * applied by the sync engine never go through enqueueOutbox.
 */
function scheduleOutboxPush(): void {
  if (!outboxPushHandler) return;
  if (outboxPushTimer) clearTimeout(outboxPushTimer);
  outboxPushTimer = setTimeout(() => {
    outboxPushTimer = null;
    outboxPushHandler?.();
  }, 800);
}

// Record a locally-originated change for upload. Called inside the same withDb()
// block as the mutation so it's consistent with the write.
async function enqueueOutbox(
  db: SQLite.SQLiteDatabase,
  kind: 'link' | 'collection',
  id: string
): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO sync_outbox (id, kind) VALUES (?, ?)', [id, kind]);
  // Kick a prompt push so edits/deletes reach other devices in ~1s instead of
  // waiting up to 10min for the safety-net interval. Debounced, fire-and-forget.
  scheduleOutboxPush();
}

function rowToCollection(row: Record<string, unknown>): Collection {
  return {
    id: row.id as string,
    name: row.name as string,
    color: (row.color as string) ?? undefined,
    sortOrder: row.sort_order as number,
    createdAt: row.created_at as string,
    updatedAt: (row.updated_at as string) ?? (row.created_at as string),
    deletedAt: (row.deleted_at as string) ?? undefined,
  };
}

export async function getLinks(): Promise<Link[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE deleted_at IS NULL ORDER BY created_at DESC'
  );
  return rows.map(rowToLink);
  });
}

export interface LinksPageFilter {
  /** Matches Index screen's TabId semantics: 'all' = not archived,
   * 'pinned' = pinned=1, 'archive' = state='archived'. Omitted = no state
   * filter at all (every non-deleted row). */
  tab?: 'all' | 'pinned' | 'archive';
  /** `null` means "no collection" (IS NULL); omit the field entirely for
   * no collection filter. */
  collectionId?: string | null;
  domain?: string;
}

export interface LinksPageCursor {
  createdAt: string;
  id: string;
}

export interface LinksPage {
  links: Link[];
  /** Pass this back as `cursor` to fetch the next page. `null` means this
   * was the last page. */
  nextCursor: LinksPageCursor | null;
}

/**
 * Keyset-paginated counterpart to getLinks() (plan §7.3) — getLinks() itself
 * is deliberately left as the unbounded "everything" query (exportLinks.ts
 * and a few other genuine whole-library consumers still want it); this is
 * for list screens, which don't need the whole table in memory just to
 * render the first screenful.
 *
 * Keyed on (created_at, id) descending — the same ordering getLinks() and
 * the UI have always used, with `id` only as a stable tiebreak (not a claim
 * that ids are chronologically meaningful; see idGenerator.ts's UUIDv7
 * migration note). Filtering (tab/collection/domain) happens in SQL, not
 * over a JS array the caller already had to load in full to filter.
 */
function buildLinksFilterClause(filter: LinksPageFilter | undefined): { conditions: string[]; params: SQLiteBindValue[] } {
  const conditions: string[] = ['deleted_at IS NULL'];
  const params: SQLiteBindValue[] = [];

  if (filter?.tab === 'pinned') {
    conditions.push('pinned = 1');
  } else if (filter?.tab === 'archive') {
    conditions.push("state = 'archived'");
  } else if (filter?.tab === 'all') {
    conditions.push("state != 'archived'");
  }

  if (filter && 'collectionId' in filter) {
    if (filter.collectionId === null) {
      conditions.push('collection_id IS NULL');
    } else {
      conditions.push('collection_id = ?');
      params.push(filter.collectionId as string);
    }
  }

  if (filter?.domain) {
    conditions.push('domain = ?');
    params.push(filter.domain);
  }

  return { conditions, params };
}

export async function getLinksPage(opts: {
  limit: number;
  cursor?: LinksPageCursor | null;
  filter?: LinksPageFilter;
}): Promise<LinksPage> {
  return withDb(async (db) => {
    const { limit, cursor, filter } = opts;
    const { conditions, params } = buildLinksFilterClause(filter);

    if (cursor) {
      conditions.push('(created_at < ? OR (created_at = ? AND id < ?))');
      params.push(cursor.createdAt, cursor.createdAt, cursor.id);
    }

    const rows = await db.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM links WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [...params, limit]
    );
    const links = rows.map(rowToLink);
    const last = links[links.length - 1];
    const nextCursor: LinksPageCursor | null =
      links.length === limit && last ? { createdAt: last.createdAt, id: last.id } : null;
    return { links, nextCursor };
  });
}

/** Matches getLinksPage's filter for an accurate header count without
 * loading any rows — a paginated list only has "how many have loaded so
 * far" otherwise. */
export async function getLinksCount(filter?: LinksPageFilter): Promise<number> {
  return withDb(async (db) => {
    const { conditions, params } = buildLinksFilterClause(filter);
    const row = await db.getFirstAsync<{ c: number }>(
      `SELECT COUNT(*) as c FROM links WHERE ${conditions.join(' AND ')}`,
      params
    );
    return row?.c ?? 0;
  });
}

/** Lightweight projection for the stale-link checker (plan §7.3) — it only
 * ever reads id/url/status/lastCheckedAt/ignored, not the full row (title,
 * description, tags, image, favicon, every resurface field, ...). */
export interface LinkLivenessRow {
  id: string;
  url: string;
  status: Link['status'];
  lastCheckedAt?: string;
  ignored?: boolean;
}

export async function getLinksForLivenessCheck(): Promise<LinkLivenessRow[]> {
  return withDb(async (db) => {
    const rows = await db.getAllAsync<{
      id: string; url: string; status: string; last_checked_at: string | null; ignored: number | null;
    }>('SELECT id, url, status, last_checked_at, ignored FROM links WHERE deleted_at IS NULL');
    return rows.map((r) => ({
      id: r.id,
      url: r.url,
      status: r.status as Link['status'],
      lastCheckedAt: r.last_checked_at ?? undefined,
      ignored: !!r.ignored,
    }));
  });
}

/** Lightweight projection for the expired-preview refresher
 * (utils/refreshLinkImage.ts): only links that have a preview image at all. */
export interface LinkImageRow {
  id: string;
  url: string;
  image: string;
  imageExpiresAt: string | null;
}

export async function getLinksWithImages(): Promise<LinkImageRow[]> {
  return withDb(async (db) => {
    return db.getAllAsync<LinkImageRow>(
      `SELECT id, url, image, image_expires_at as imageExpiresAt FROM links
       WHERE deleted_at IS NULL AND image IS NOT NULL AND image != ''`
    );
  });
}

export async function getLinkById(id: string): Promise<Link | null> {
  return withDb(async (db) => {
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE id = ?',
    [id]
  );
  return row ? rowToLink(row) : null;
  });
}

export async function findByUrl(url: string): Promise<Link | null> {
  log('[findByUrl] ▶ querying:', url);
  return withDb(async (db) => {
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE (url = ? OR original_url = ?) AND deleted_at IS NULL',
    [url, url]
  );
  const result = row ? rowToLink(row) : null;
  log('[findByUrl] ◀', result ? 'found: ' + result.id : 'not found');
  return result;
  });
}

export async function saveLink(link: Link): Promise<boolean> {
  return withDb(async (db) => {
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO links
      (id, url, url_key, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id, updated_at,
       image_expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      link.id,
      link.url,
      canonicalUrlKey(link.url),
      link.originalUrl ?? null,
      link.status,
      link.errorDetail ?? null,
      link.title,
      link.description,
      link.domain,
      link.platform ?? null,
      null,
      link.image ?? null,
      link.favicon ?? null,
      link.createdAt,
      link.pinned ? 1 : 0,
      link.state ?? 'unread',
      JSON.stringify(link.tags ?? []),
      link.author ?? null,
      link.ignored ? 1 : 0,
      link.collectionId ?? null,
      link.resurfaceEnabled ? 1 : 0,
      link.resurfaceIntervalIdx ?? -1,
      link.reminderChoice ?? null,
      link.nextResurfaceAt ?? null,
      link.skipResurface ? 1 : 0,
      link.notificationId ?? null,
      link.updatedAt ?? nowIso(),
      link.imageExpiresAt ?? null,
    ]
  );
  const inserted = (result.changes ?? 0) > 0;
  if (inserted) await enqueueOutbox(db, 'link', link.id);
  return inserted;
  });
}

/**
 * Duplicate prevention here is now structural (plan §7.2), not advisory.
 * The old implementation did a SELECT-then-INSERT inside a `withTransactionAsync`
 * block — which sounds atomic but wasn't across two different SQLite
 * *connections*: the Android share activity opens its own connection to the
 * same db file (`useNewConnection: true`), so its deferred/read transaction
 * could see "no existing row" from a snapshot taken before the main app's
 * concurrent INSERT committed, and both would insert. A single
 * `INSERT ... ON CONFLICT(url_key) WHERE deleted_at IS NULL DO NOTHING` is
 * atomic at the SQLite engine level regardless of how many connections are
 * racing it — `changes()` tells us which one actually won.
 *
 * Scope note: url_key is derived only from `link.url` (matching what the
 * UNIQUE index enforces), not `link.originalUrl` — the old check also
 * matched a new link's url against existing rows' original_url. That
 * richer cross-field case (and any other pre-existing duplicate) is still
 * caught, just not synchronously here — dedupeLinksByUrl() (plan §8.1)
 * already runs after every sync pull that changes links and merges those.
 */
export async function saveLinkWithDuplicateCheck(link: Link): Promise<{ success: boolean; duplicate: boolean }> {
  log('[saveLinkWithDuplicateCheck] ▶ saving:', link.url, '| id:', link.id);
  return withDb(async (db) => {
  const result = await db.runAsync(
    `INSERT INTO links
      (id, url, url_key, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id, updated_at,
       image_expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(url_key) WHERE deleted_at IS NULL DO NOTHING`,
    [
      link.id,
      link.url,
      canonicalUrlKey(link.url),
      link.originalUrl ?? null,
      link.status,
      link.errorDetail ?? null,
      link.title,
      link.description,
      link.domain,
      link.platform ?? null,
      null,
      link.image ?? null,
      link.favicon ?? null,
      link.createdAt,
      link.pinned ? 1 : 0,
      link.state ?? 'unread',
      JSON.stringify(link.tags ?? []),
      link.author ?? null,
      link.ignored ? 1 : 0,
      link.collectionId ?? null,
      link.resurfaceEnabled ? 1 : 0,
      link.resurfaceIntervalIdx ?? -1,
      link.reminderChoice ?? null,
      link.nextResurfaceAt ?? null,
      link.skipResurface ? 1 : 0,
      link.notificationId ?? null,
      link.updatedAt ?? nowIso(),
      link.imageExpiresAt ?? null,
    ]
  );
  const success = (result.changes ?? 0) > 0;
  if (!success) {
    log('[saveLinkWithDuplicateCheck] ✗ duplicate (url_key conflict)');
    return { success: false, duplicate: true };
  }
  await enqueueOutbox(db, 'link', link.id);
  log('[saveLinkWithDuplicateCheck] ✓ saved, changes:', result.changes);
  return { success: true, duplicate: false };
  });
}

export async function updateLink(id: string, changes: Partial<Link>): Promise<void> {
  return withDb(async (db) => {
  const fieldMap: Record<string, string> = {
    url: 'url',
    originalUrl: 'original_url',
    status: 'status',
    title: 'title',
    description: 'description',
    domain: 'domain',
    platform: 'platform',
    image: 'image',
    imageExpiresAt: 'image_expires_at',
    favicon: 'favicon',
    lastCheckedAt: 'last_checked_at',
    pinned: 'pinned',
    state: 'state',
    tags: 'tags',
    author: 'author',
    ignored: 'ignored',
    collectionId: 'collection_id',
    resurfaceEnabled: 'resurface_enabled',
    resurfaceIntervalIdx: 'resurface_interval_idx',
    lastSurfacedAt: 'last_surfaced_at',
    nextResurfaceAt: 'next_resurface_at',
    reminderChoice: 'reminder_choice',
    readAt: 'read_at',
    skipResurface: 'skip_resurface',
    notificationId: 'notification_id',
    errorDetail: 'error_detail',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
  };

  const setClauses: string[] = [];
  const values: SQLiteBindValue[] = [];

  for (const [key, col] of Object.entries(fieldMap)) {
    if (key in changes) {
      setClauses.push(`${col} = ?`);
      const val = changes[key as keyof Link];
      if (key === 'pinned' || key === 'ignored' || key === 'resurfaceEnabled' || key === 'skipResurface') {
        values.push(val ? 1 : 0);
      } else if (key === 'tags') {
        values.push(JSON.stringify(val ?? []));
      } else if (key === 'resurfaceIntervalIdx') {
        values.push((val as number) ?? -1);
      } else {
        values.push((val ?? null) as SQLiteBindValue);
      }
    }
  }

  // No caller updates `url` today (confirmed by grep — the only thing that
  // ever changes it is the sync layer, which goes through
  // applyRemoteLink/writeRemoteLinkRaw instead, not updateLink). Kept as a
  // safety net: if that ever changes, url_key silently going stale would
  // break the plan §7.2 unique index's whole reason for existing.
  if ('url' in changes && typeof changes.url === 'string') {
    setClauses.push('url_key = ?');
    values.push(canonicalUrlKey(changes.url));
  }

  if (setClauses.length === 0) return;
  // lastCheckedAt is a liveness-probe timestamp (linkCheckerScheduler runs it
  // on every stale link on every home-screen focus), not user-visible data —
  // it must not by itself dirty the sync record, or every checked link
  // re-uploads its entire JSON row to Supabase just to record that a probe
  // ran. If some OTHER real field changed alongside it (e.g. `status` really
  // did flip to 'dead'), that's genuine information worth syncing, so the
  // stamp/outbox still fire in that case.
  const SILENT_FIELDS = new Set(['updatedAt', 'lastCheckedAt']);
  const hasSyncWorthyChange = Object.keys(changes).some((k) => !SILENT_FIELDS.has(k));
  // Stamp updated_at on every local mutation worth syncing. The sync layer
  // applying a remote row passes updatedAt explicitly (server value), in
  // which case we don't override it.
  if (!('updatedAt' in changes) && hasSyncWorthyChange) {
    setClauses.push('updated_at = ?');
    values.push(nowIso());
  }
  values.push(id);
  await db.runAsync(`UPDATE links SET ${setClauses.join(', ')} WHERE id = ?`, values);
  // Skip the outbox when the sync layer is applying a remote row (it passes
  // updatedAt explicitly), and when nothing sync-worthy changed; only
  // enqueue genuinely local, sync-worthy edits.
  if (!('updatedAt' in changes) && hasSyncWorthyChange) await enqueueOutbox(db, 'link', id);
  });
}

export async function deleteLink(id: string): Promise<void> {
  return withDb(async (db) => {
  // Soft delete: set a tombstone so the deletion propagates to other devices.
  const ts = nowIso();
  await db.runAsync('UPDATE links SET deleted_at = ?, updated_at = ? WHERE id = ?', [ts, ts, id]);
  await enqueueOutbox(db, 'link', id);
  });
}

export async function deleteLinks(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  return withDb(async (db) => {
  const ts = nowIso();
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(
    `UPDATE links SET deleted_at = ?, updated_at = ? WHERE id IN (${placeholders})`,
    [ts, ts, ...ids]
  );
  for (const id of ids) await enqueueOutbox(db, 'link', id);
  });
}

export async function getCollectionById(id: string): Promise<Collection | null> {
  return withDb(async (db) => {
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM collections WHERE id = ?',
    [id]
  );
  if (!row) return null;
  return rowToCollection(row);
  });
}

export async function getCollections(): Promise<Collection[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM collections WHERE deleted_at IS NULL ORDER BY sort_order ASC, created_at DESC'
  );
  return rows.map(rowToCollection);
  });
}

export async function createCollection(name: string, color?: string): Promise<Collection> {
  return withDb(async (db) => {
  const id = `col_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = nowIso();
  const maxSort = await db.getFirstAsync<{ m: number }>(
    'SELECT MAX(sort_order) as m FROM collections'
  );
  const sortOrder = (maxSort?.m ?? -1) + 1;
  await db.runAsync(
    'INSERT INTO collections (id, name, color, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [id, name.trim(), color ?? null, sortOrder, createdAt, createdAt]
  );
  await enqueueOutbox(db, 'collection', id);
  const collection = { id, name: name.trim(), color, sortOrder, createdAt, updatedAt: createdAt };
  return collection;
  });
}

export async function updateCollection(id: string, changes: Partial<Collection>): Promise<void> {
  return withDb(async (db) => {
  const setClauses: string[] = [];
  const values: SQLiteBindValue[] = [];
  if (changes.name !== undefined) {
    setClauses.push('name = ?');
    values.push(changes.name.trim());
  }
  if (changes.color !== undefined) {
    setClauses.push('color = ?');
    values.push(changes.color ?? null);
  }
  if (changes.deletedAt !== undefined) {
    setClauses.push('deleted_at = ?');
    values.push(changes.deletedAt ?? null);
  }
  if (setClauses.length === 0) return;
  // Stamp updated_at unless the sync layer passed an explicit (server) value.
  if (changes.updatedAt !== undefined) {
    setClauses.push('updated_at = ?');
    values.push(changes.updatedAt);
  } else {
    setClauses.push('updated_at = ?');
    values.push(nowIso());
  }
  values.push(id);
  await db.runAsync(`UPDATE collections SET ${setClauses.join(', ')} WHERE id = ?`, values);
  if (!('updatedAt' in changes)) await enqueueOutbox(db, 'collection', id);
  });
}

export async function deleteCollection(id: string): Promise<void> {
  return withDb(async (db) => {
  // Soft delete the collection and uncategorize its links, bumping updated_at on
  // both so the changes propagate to other devices.
  const ts = nowIso();
  const affected = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM links WHERE collection_id = ?', [id]
  );
  await db.runAsync('UPDATE links SET collection_id = NULL, updated_at = ? WHERE collection_id = ?', [ts, id]);
  await db.runAsync('UPDATE collections SET deleted_at = ?, updated_at = ? WHERE id = ?', [ts, ts, id]);
  await enqueueOutbox(db, 'collection', id);
  for (const row of affected) await enqueueOutbox(db, 'link', row.id);
  });
}

export async function getDistinctTags(): Promise<string[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<{ tags: string }>(
    "SELECT DISTINCT tags FROM links WHERE deleted_at IS NULL AND tags IS NOT NULL AND tags != '' AND tags != '[]'"
  );
  const tagSet = new Set<string>();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.tags);
      if (Array.isArray(parsed)) {
        for (const t of parsed) {
          if (typeof t === 'string' && t.trim()) tagSet.add(t.trim().toLowerCase());
        }
      }
    } catch {
      // Skip malformed JSON
    }
  }
  return Array.from(tagSet).sort();
  });
}

/**
 * Turns free-typed search text into a safe FTS5 MATCH expression. Each
 * whitespace-separated word becomes a quoted-literal prefix query
 * (`"word"*`): quoting treats characters the user typed (`AND`, `OR`, `-`,
 * `"`, column filters, etc.) as literal text instead of FTS5 query syntax,
 * and the trailing `*` keeps "type-ahead" matching on a partial word working
 * — multiple words implicitly AND together (every word's prefix must appear
 * somewhere across the indexed columns).
 */
function toFtsPrefixQuery(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map(word => `"${word.replace(/"/g, '""')}"*`)
    .join(' ');
}

export async function searchLinks(query: string): Promise<Link[]> {
  const trimmed = query.trim();
  if (!trimmed) return getLinks();
  return withDb(async (db) => {

  try {
    const rows = await db.getAllAsync<Record<string, unknown>>(
      `SELECT l.* FROM links l
       INNER JOIN links_fts f ON f.rowid = l.rowid
       WHERE links_fts MATCH ? AND l.deleted_at IS NULL
       ORDER BY rank, l.created_at DESC`,
      [toFtsPrefixQuery(trimmed)]
    );
    // Trust FTS5's result even when empty — a real "no matches" result is
    // not the same thing as FTS5 being unavailable, and treating it as such
    // (the previous `if (rows.length > 0)` gate) silently masked the
    // difference and gave a query FTS had already correctly resolved to
    // zero a second, LIKE-based chance it shouldn't have gotten.
    return rows.map(rowToLink);
  } catch {
    // FTS5 not available (or a malformed MATCH expression slipped through
    // toFtsPrefixQuery) — fall back to LIKE across the same fields the FTS
    // index now covers.
  }

  const like = `%${trimmed}%`;
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE (title LIKE ? OR url LIKE ? OR domain LIKE ? OR tags LIKE ?)
       AND deleted_at IS NULL
     ORDER BY created_at DESC`,
    [like, like, like, like]
  );
  return rows.map(rowToLink);
  });
}

export async function getDistinctDomains(): Promise<string[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<{ domain: string }>(
    "SELECT DISTINCT domain FROM links WHERE deleted_at IS NULL AND domain IS NOT NULL AND domain != '' ORDER BY domain ASC"
  );
  return rows.map(r => r.domain).filter(Boolean);
  });
}

export async function getEligibleResurfaceLinks(now: Date): Promise<Link[]> {
  return withDb(async (db) => {
  const nowIso = now.toISOString();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE deleted_at IS NULL
       AND resurface_enabled = 1
       AND skip_resurface = 0
       AND state != 'archived'
       AND read_at IS NULL
       AND next_resurface_at IS NOT NULL
       AND next_resurface_at <= ?
     ORDER BY created_at DESC`,
    [nowIso]
  );
  return rows.map(rowToLink).filter(link => {
    if (link.status === 'dead' && !link.ignored) return false;
    return true;
  });
  });
}

export async function getLinksWithPendingResurface(now: string): Promise<Link[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE deleted_at IS NULL
       AND resurface_enabled = 1
       AND skip_resurface = 0
       AND state != 'archived'
       AND next_resurface_at > ?
       AND notification_id IS NULL
     ORDER BY next_resurface_at ASC`,
    [now]
  );
  return rows.map(rowToLink).filter(link => {
    if (link.status === 'dead' && !link.ignored) return false;
    return true;
  });
  });
}

// --- Sync support ----------------------------------------------------------

// `seq` is the row's SQLite `rowid` at read time — not a value we assign.
// `INSERT OR REPLACE` (enqueueOutbox below) deletes-and-reinserts a row on
// conflict, which SQLite always gives a fresh rowid distinct from whatever
// the row had before (verified empirically: re-enqueuing the same (id,kind)
// while an old rowid is held in memory produces a different rowid). That's
// exactly the "has this entry been superseded by a newer edit since I
// snapshotted it" signal plan §5.2 needs — removeOutboxEntries below deletes
// by (id, kind, rowid), so a mid-flight re-enqueue's fresh rowid makes the
// stale delete a no-op and the newer edit survives to the next push.
export interface OutboxEntry { id: string; kind: 'link' | 'collection'; seq: number; }

/**
 * Seed the outbox with EVERY existing local record (links + collections,
 * including tombstones). Used once per user on first sync so a library that
 * predates sync gets uploaded. Idempotent (INSERT OR IGNORE).
 */
export async function seedOutboxFromLocal(): Promise<void> {
  return withDb(async (db) => {
    await db.execAsync(`INSERT OR IGNORE INTO sync_outbox (id, kind) SELECT id, 'link' FROM links`);
    await db.execAsync(`INSERT OR IGNORE INTO sync_outbox (id, kind) SELECT id, 'collection' FROM collections`);
  });
}

/**
 * Collapse duplicate live links (same canonical URL) into one survivor chosen
 * by the shared sync contract, merging the losers' tags/collection/reminder
 * into it and tombstoning the losers (both enqueued for upload). The contract
 * is identical on the extension, so every device picks the same survivor.
 * Also backfills url_key for live rows missing it (remote rows parked with a
 * NULL key by applyRemoteLinksBatch, anonymous-merge rows). Takes the handle
 * directly so it is safe to call from migrations and the anonymous merge,
 * which run while withDb() callers are parked. Returns tombstoned ids.
 */
async function dedupeLinksInDb(db: SQLite.SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE deleted_at IS NULL'
  );
  const links = rows.map(rowToLink);
  const removedIds: string[] = [];

  const groups = planDedupe(links, (l) => {
    const keys = [canonicalUrlKey(l.url)];
    if (l.originalUrl) keys.push(canonicalUrlKey(l.originalUrl));
    return keys;
  });

  const ts = nowIso();
  for (const { survivor, losers, changes } of groups) {
    const loserIds = losers.map((l) => l.id);
    const ph = loserIds.map(() => '?').join(',');
    await db.runAsync(`UPDATE links SET deleted_at = ?, updated_at = ? WHERE id IN (${ph})`, [ts, ts, ...loserIds]);
    for (const id of loserIds) await enqueueOutbox(db, 'link', id);

    if (Object.keys(changes).length > 0) {
      const sets: string[] = [];
      const values: SQLiteBindValue[] = [];
      if (changes.tags) { sets.push('tags = ?'); values.push(JSON.stringify(changes.tags)); }
      if (changes.collectionId !== undefined) { sets.push('collection_id = ?'); values.push(changes.collectionId ?? null); }
      if (changes.pinned) { sets.push('pinned = 1'); }
      if (changes.resurfaceEnabled) {
        sets.push('resurface_enabled = 1', 'resurface_interval_idx = ?', 'next_resurface_at = ?', 'reminder_choice = ?');
        values.push(changes.resurfaceIntervalIdx ?? -1, changes.nextResurfaceAt ?? null, changes.reminderChoice ?? null);
      }
      sets.push('updated_at = ?');
      values.push(ts, survivor.id);
      await db.runAsync(`UPDATE links SET ${sets.join(', ')} WHERE id = ?`, values);
      await enqueueOutbox(db, 'link', survivor.id);
    }
    removedIds.push(...loserIds);
  }
  if (removedIds.length > 0) breadcrumbDedupeMerge(groups.length, removedIds.length);

  const missingKey = await db.getAllAsync<{ id: string; url: string }>(
    'SELECT id, url FROM links WHERE deleted_at IS NULL AND url_key IS NULL'
  );
  for (const row of missingKey) {
    await db.runAsync(
      `UPDATE links SET url_key = ? WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM links o WHERE o.url_key = ? AND o.deleted_at IS NULL AND o.id <> ?)`,
      [canonicalUrlKey(row.url), row.id, canonicalUrlKey(row.url), row.id]
    );
  }
  return removedIds;
}

export async function dedupeLinksByUrl(): Promise<string[]> {
  return withDb((db) => dedupeLinksInDb(db));
}

/** Pending locally-originated changes awaiting upload. */
export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<{ id: string; kind: string; seq: number }>(
    'SELECT id, kind, rowid AS seq FROM sync_outbox'
  );
  return rows.map(r => ({ id: r.id, kind: r.kind as 'link' | 'collection', seq: r.seq }));
  });
}

/** Remove entries from the outbox after a successful push. Guards on `seq`
 * (the rowid snapshotted by getOutboxEntries): if the same (id, kind) was
 * re-enqueued after that snapshot — a mid-flight edit landing between the
 * push's read and this removal — its row now has a different rowid, so this
 * delete simply won't match it, and the newer edit stays queued. See
 * OutboxEntry's doc comment and plan §5.2. */
export async function removeOutboxEntries(entries: OutboxEntry[]): Promise<void> {
  if (entries.length === 0) return;
  return withDb(async (db) => {
  await db.withTransactionAsync(async () => {
    for (const e of entries) {
      await db.runAsync('DELETE FROM sync_outbox WHERE id = ? AND kind = ? AND rowid = ?', [e.id, e.kind, e.seq]);
    }
  });
  });
}

async function readLinkRaw(db: SQLite.SQLiteDatabase, id: string): Promise<Link | null> {
  const row = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM links WHERE id = ?', [id]);
  return row ? rowToLink(row) : null;
}

async function readCollectionRaw(db: SQLite.SQLiteDatabase, id: string): Promise<Collection | null> {
  const row = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM collections WHERE id = ?', [id]);
  return row ? rowToCollection(row) : null;
}

async function writeRemoteLinkRaw(db: SQLite.SQLiteDatabase, link: Link, parkUrlKey = false): Promise<void> {
  // notification_id is deliberately excluded from the ON CONFLICT SET
  // clause (though still bound as NULL for a brand-new row's INSERT): it's
  // an OS-local scheduled-notification identifier, meaningless on any
  // device other than the one that scheduled it. A remote row's value
  // refers to nothing here — same class of mistake as lastCheckedAt (plan
  // §7.6) but worse, since overwriting it here would actively orphan
  // whatever notification THIS device already has scheduled for this link.
  //
  // Two chained ON CONFLICT clauses (plan §7.2's url_key unique index):
  // the first handles the normal case (this id already exists locally —
  // update it). The second guards a real cross-device edge case the plan
  // doesn't call out explicitly: two devices independently save the same
  // URL while both offline (different ids, no server-side url_key
  // constraint), each pushes fine, then each pulls the OTHER's row —
  // without this second clause that INSERT/UPDATE would violate the LOCAL
  // partial unique index and throw, breaking sync entirely over one
  // duplicate. DO NOTHING here is the safe, conservative choice: no data is
  // deleted anywhere (both rows still exist server-side), this device just
  // keeps whichever row it already has for that URL instead of crashing.
  // Verified empirically that SQLite resolves chained ON CONFLICT targets
  // in sequence, including when the first clause's UPDATE is what creates
  // the second conflict.
  // parkUrlKey: store with a NULL url_key (outside the unique index) because a
  // different live local row already holds this key. dedupeLinksInDb resolves
  // the pair and restores the key on the survivor.
  const urlKey = parkUrlKey ? null : canonicalUrlKey(link.url);
  await db.runAsync(
    `INSERT INTO links
      (id, url, url_key, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, last_checked_at, pinned, state, tags, author,
       ignored, collection_id, resurface_enabled, resurface_interval_idx, last_surfaced_at,
       next_resurface_at, reminder_choice, read_at, skip_resurface, notification_id, updated_at, deleted_at,
       image_expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       url=excluded.url, url_key=excluded.url_key, original_url=excluded.original_url, status=excluded.status,
       error_detail=excluded.error_detail, title=excluded.title, description=excluded.description, domain=excluded.domain,
       platform=excluded.platform, platform_icon=excluded.platform_icon, image=excluded.image, favicon=excluded.favicon,
       created_at=excluded.created_at, last_checked_at=excluded.last_checked_at, pinned=excluded.pinned,
       state=excluded.state, tags=excluded.tags, author=excluded.author, ignored=excluded.ignored,
       collection_id=excluded.collection_id, resurface_enabled=excluded.resurface_enabled,
       resurface_interval_idx=excluded.resurface_interval_idx, last_surfaced_at=excluded.last_surfaced_at,
       next_resurface_at=excluded.next_resurface_at, reminder_choice=excluded.reminder_choice,
       read_at=excluded.read_at, skip_resurface=excluded.skip_resurface,
       updated_at=excluded.updated_at, deleted_at=excluded.deleted_at, image_expires_at=excluded.image_expires_at
     ON CONFLICT(url_key) WHERE deleted_at IS NULL DO NOTHING`,
    [
      link.id, link.url, urlKey, link.originalUrl ?? null, link.status, link.errorDetail ?? null, link.title,
      link.description, link.domain, link.platform ?? null, null, link.image ?? null, link.favicon ?? null,
      link.createdAt, link.lastCheckedAt ?? null, link.pinned ? 1 : 0, link.state ?? 'unread',
      JSON.stringify(link.tags ?? []), link.author ?? null, link.ignored ? 1 : 0, link.collectionId ?? null,
      link.resurfaceEnabled ? 1 : 0, link.resurfaceIntervalIdx ?? -1, link.lastSurfacedAt ?? null,
      link.nextResurfaceAt ?? null, link.reminderChoice ?? null, link.readAt ?? null, link.skipResurface ? 1 : 0,
      null, link.updatedAt ?? nowIso(), link.deletedAt ?? null, link.imageExpiresAt ?? null,
    ]
  );
}

async function writeRemoteCollectionRaw(db: SQLite.SQLiteDatabase, col: Collection): Promise<void> {
  await db.runAsync(
    `INSERT INTO collections (id, name, color, sort_order, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name=excluded.name, color=excluded.color, sort_order=excluded.sort_order,
       created_at=excluded.created_at, updated_at=excluded.updated_at, deleted_at=excluded.deleted_at`,
    [
      col.id, col.name, col.color ?? null, col.sortOrder ?? 0,
      col.createdAt, col.updatedAt ?? nowIso(), col.deletedAt ?? null,
    ]
  );
}

/**
 * Seed the shared starter collections into a signed-in account that has none
 * (not even tombstones — deleting every collection must stick). Called by the
 * sync engine only after a successful full pull, so the account's real state
 * is known first. The rows carry an EPOCH edit time, so any server-side
 * version always wins over them. Returns true if it seeded.
 */
export async function seedDefaultCollectionsIfEmpty(): Promise<boolean> {
  return withDb(async (db) => {
    const count = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM collections');
    if ((count?.c ?? 0) > 0) return false;
    await db.withTransactionAsync(async () => {
      for (const d of defaultCollectionRecords()) {
        await db.runAsync(
          'INSERT OR IGNORE INTO collections (id, name, color, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          [d.id, d.name, d.color, d.sortOrder, d.createdAt, d.editedAt]
        );
        await enqueueOutbox(db, 'collection', d.id);
      }
    });
    return true;
  });
}

/**
 * Read a link by id INCLUDING tombstones (deleted_at set) — used by the sync
 * push so deletions are uploaded. Returns null only if the row truly doesn't exist.
 */
export async function getLinkByIdIncludingDeleted(id: string): Promise<Link | null> {
  return withDb((db) => readLinkRaw(db, id));
}

export async function getCollectionByIdIncludingDeleted(id: string): Promise<Collection | null> {
  return withDb((db) => readCollectionRaw(db, id));
}

const BATCH_READ_CHUNK = 500;

/**
 * Batched counterpart to getLinkByIdIncludingDeleted — one `WHERE id IN (...)`
 * query per ~500 ids instead of one query per id. Used by the sync push
 * (plan §8.2) to snapshot the whole outbox without N sequential round trips.
 */
export async function getLinksByIdsIncludingDeleted(ids: string[]): Promise<Map<string, Link>> {
  if (ids.length === 0) return new Map();
  return withDb(async (db) => {
    const out = new Map<string, Link>();
    for (let i = 0; i < ids.length; i += BATCH_READ_CHUNK) {
      const chunk = ids.slice(i, i + BATCH_READ_CHUNK);
      const ph = chunk.map(() => '?').join(',');
      const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM links WHERE id IN (${ph})`, chunk);
      for (const row of rows) {
        const link = rowToLink(row);
        out.set(link.id, link);
      }
    }
    return out;
  });
}

export async function getCollectionsByIdsIncludingDeleted(ids: string[]): Promise<Map<string, Collection>> {
  if (ids.length === 0) return new Map();
  return withDb(async (db) => {
    const out = new Map<string, Collection>();
    for (let i = 0; i < ids.length; i += BATCH_READ_CHUNK) {
      const chunk = ids.slice(i, i + BATCH_READ_CHUNK);
      const ph = chunk.map(() => '?').join(',');
      const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM collections WHERE id IN (${ph})`, chunk);
      for (const row of rows) {
        const col = rowToCollection(row);
        out.set(col.id, col);
      }
    }
    return out;
  });
}

/**
 * Upsert a link received from the cloud. Does NOT touch the outbox, so pulled
 * rows are never echoed back. The caller (sync engine) has already decided this
 * row wins by LWW. updated_at/deleted_at are the server-authoritative values.
 */
export async function applyRemoteLink(link: Link): Promise<void> {
  return withDb((db) => writeRemoteLinkRaw(db, link));
}

/** Upsert a collection received from the cloud. Does NOT touch the outbox. */
export async function applyRemoteCollection(col: Collection): Promise<void> {
  return withDb((db) => writeRemoteCollectionRaw(db, col));
}

/**
 * Batched counterpart to applying rows one at a time via applyRemoteLink —
 * one transaction for the whole batch instead of one getLinkById +
 * applyRemoteLink round trip per row (plan §8.2). Still LWW-guarded per row,
 * same rule as syncEngine.ts's applyRow: a row only overwrites the local
 * copy when it's at least as new. Returns the ids that were actually
 * applied (skipped ids had a newer local copy).
 */
export async function applyRemoteLinksBatch(links: Link[]): Promise<string[]> {
  if (links.length === 0) return [];
  return withDb(async (db) => {
    const applied: string[] = [];
    await db.withTransactionAsync(async () => {
      for (const link of links) {
        const local = await readLinkRaw(db, link.id);
        if (!remoteWins(link, local)) continue;
        let park = false;
        if (!link.deletedAt) {
          const clash = await db.getFirstAsync<{ id: string }>(
            'SELECT id FROM links WHERE url_key = ? AND deleted_at IS NULL AND id <> ?',
            [canonicalUrlKey(link.url), link.id]
          );
          park = !!clash;
        }
        await writeRemoteLinkRaw(db, link, park);
        applied.push(link.id);
      }
    });
    return applied;
  });
}

export async function applyRemoteCollectionsBatch(cols: Collection[]): Promise<string[]> {
  if (cols.length === 0) return [];
  return withDb(async (db) => {
    const applied: string[] = [];
    await db.withTransactionAsync(async () => {
      for (const col of cols) {
        const local = await readCollectionRaw(db, col.id);
        if (remoteWins(col, local)) {
          await writeRemoteCollectionRaw(db, col);
          applied.push(col.id);
        }
      }
    });
    return applied;
  });
}

export async function getLinksSavedOnDay(targetDate: Date): Promise<Link[]> {
  return withDb(async (db) => {
  const targetDay = targetDate.toISOString().split('T')[0];
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE deleted_at IS NULL
       AND DATE(created_at) = ?
       AND state != 'archived'
     ORDER BY created_at DESC`,
    [targetDay]
  );
  return rows.map(rowToLink).filter(link => {
    if (link.status === 'dead' && !link.ignored) return false;
    return true;
  });
  });
}

