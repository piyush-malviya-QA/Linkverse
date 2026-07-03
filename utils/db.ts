import * as SQLite from 'expo-sqlite';
import type { SQLiteBindValue } from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { Link, Collection } from '../interfaces/interfaces';
import { getDomain } from './urlUtils';
import { getFallbackThumbnail } from './imageValidator';
import { log, capture, captureDbInit, captureMigration } from './sentry';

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
      ].join(', ');
      // Collections first (links reference collection_id), best-effort.
      try {
        await db.execAsync(
          `INSERT OR IGNORE INTO collections (${COLLECTION_COLS}) SELECT ${COLLECTION_COLS} FROM anon.collections`
        );
      } catch { /* anon may predate collections table */ }
      // Links: skip any URL the account already has, so a re-saved URL doesn't
      // become a duplicate (id collisions are handled by INSERT OR IGNORE).
      await db.execAsync(
        `INSERT OR IGNORE INTO links (${LINK_COLS}) SELECT ${LINK_COLS} FROM anon.links WHERE url NOT IN (SELECT url FROM main.links)`
      );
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

  await verifySchemaHealth(db);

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
      const count = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM collections');
      if ((count?.c ?? 0) === 0) {
        const defaults = [
          { id: 'col_default_reading', name: 'Reading queue', icon: '📚', color: '#2563eb', sort: 0 },
          { id: 'col_default_research', name: 'Research vault', icon: '🧪', color: '#059669', sort: 1 },
          { id: 'col_default_design', name: 'Design files', icon: '🎨', color: '#7c3aed', sort: 2 },
          { id: 'col_default_inbox', name: 'Inbox', icon: '📥', color: '#ea580c', sort: 3 },
        ];
        const now = new Date().toISOString();
        for (const d of defaults) {
          await db.runAsync(
            'INSERT OR IGNORE INTO collections (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
            [d.id, d.name, d.color, d.sort, now]
          );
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

const nowIso = () => new Date().toISOString();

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
      (id, url, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      link.id,
      link.url,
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
    ]
  );
  const inserted = (result.changes ?? 0) > 0;
  if (inserted) await enqueueOutbox(db, 'link', link.id);
  return inserted;
  });
}

export async function saveLinkWithDuplicateCheck(link: Link): Promise<{ success: boolean; duplicate: boolean }> {
  log('[saveLinkWithDuplicateCheck] ▶ saving:', link.url, '| id:', link.id);
  return withDb(async (db) => {
  let outcome: { success: boolean; duplicate: boolean } = { success: false, duplicate: false };
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM links WHERE (url = ? OR original_url = ?) AND deleted_at IS NULL',
      [link.url, link.url]
    );
    if (existing) {
      log('[saveLinkWithDuplicateCheck] ✗ duplicate found:', existing.id);
      outcome = { success: false, duplicate: true };
      return;
    }
    const result = await db.runAsync(
      `INSERT INTO links
        (id, url, original_url, status, error_detail, title, description, domain,
         platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
         resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        link.id,
        link.url,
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
      ]
    );
    outcome = { success: (result.changes ?? 0) > 0, duplicate: false };
    if (outcome.success) await enqueueOutbox(db, 'link', link.id);
    log('[saveLinkWithDuplicateCheck] ✓ saved, changes:', result.changes);
  });
  return outcome;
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

  if (setClauses.length === 0) return;
  // Stamp updated_at on every local mutation so the change is picked up by sync.
  // The sync layer applying a remote row passes updatedAt explicitly (server
  // value), in which case we don't override it.
  if (!('updatedAt' in changes)) {
    setClauses.push('updated_at = ?');
    values.push(nowIso());
  }
  values.push(id);
  await db.runAsync(`UPDATE links SET ${setClauses.join(', ')} WHERE id = ?`, values);
  // Skip the outbox when the sync layer is applying a remote row (it passes
  // updatedAt explicitly); only enqueue genuinely local edits.
  if (!('updatedAt' in changes)) await enqueueOutbox(db, 'link', id);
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
      [trimmed]
    );
    if (rows.length > 0) return rows.map(rowToLink);
  } catch {
    // FTS5 not available, fall back to LIKE
  }

  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links WHERE title LIKE ? AND deleted_at IS NULL ORDER BY created_at DESC`,
    [`%${trimmed}%`]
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

export interface OutboxEntry { id: string; kind: 'link' | 'collection'; }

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
 * Collapse duplicate live links that share a URL: keep the lexicographically
 * smallest id, soft-delete the rest (enqueued for upload). The rule is
 * deterministic, so every device picks the same survivor and they converge.
 * Run after a pull so cross-device duplicates are visible. Returns tombstoned ids.
 */
export async function dedupeLinksByUrl(): Promise<string[]> {
  return withDb(async (db) => {
    const dups = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM links
       WHERE deleted_at IS NULL
         AND id NOT IN (SELECT MIN(id) FROM links WHERE deleted_at IS NULL GROUP BY url)`
    );
    if (dups.length === 0) return [];
    const ids = dups.map(r => r.id);
    const ts = nowIso();
    const ph = ids.map(() => '?').join(',');
    await db.runAsync(`UPDATE links SET deleted_at = ?, updated_at = ? WHERE id IN (${ph})`, [ts, ts, ...ids]);
    for (const id of ids) await enqueueOutbox(db, 'link', id);
    return ids;
  });
}

/** Pending locally-originated changes awaiting upload. */
export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  return withDb(async (db) => {
  const rows = await db.getAllAsync<{ id: string; kind: string }>(
    'SELECT id, kind FROM sync_outbox'
  );
  return rows.map(r => ({ id: r.id, kind: r.kind as 'link' | 'collection' }));
  });
}

/** Remove entries from the outbox after a successful push. */
export async function removeOutboxEntries(entries: OutboxEntry[]): Promise<void> {
  if (entries.length === 0) return;
  return withDb(async (db) => {
  await db.withTransactionAsync(async () => {
    for (const e of entries) {
      await db.runAsync('DELETE FROM sync_outbox WHERE id = ? AND kind = ?', [e.id, e.kind]);
    }
  });
  });
}

/**
 * Read a link by id INCLUDING tombstones (deleted_at set) — used by the sync
 * push so deletions are uploaded. Returns null only if the row truly doesn't exist.
 */
export async function getLinkByIdIncludingDeleted(id: string): Promise<Link | null> {
  return withDb(async (db) => {
  const row = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM links WHERE id = ?', [id]);
  return row ? rowToLink(row) : null;
  });
}

export async function getCollectionByIdIncludingDeleted(id: string): Promise<Collection | null> {
  return withDb(async (db) => {
  const row = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM collections WHERE id = ?', [id]);
  return row ? rowToCollection(row) : null;
  });
}

/**
 * Upsert a link received from the cloud. Does NOT touch the outbox, so pulled
 * rows are never echoed back. The caller (sync engine) has already decided this
 * row wins by LWW. updated_at/deleted_at are the server-authoritative values.
 */
export async function applyRemoteLink(link: Link): Promise<void> {
  return withDb(async (db) => {
  await db.runAsync(
    `INSERT INTO links
      (id, url, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, last_checked_at, pinned, state, tags, author,
       ignored, collection_id, resurface_enabled, resurface_interval_idx, last_surfaced_at,
       next_resurface_at, reminder_choice, read_at, skip_resurface, notification_id, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       url=excluded.url, original_url=excluded.original_url, status=excluded.status, error_detail=excluded.error_detail,
       title=excluded.title, description=excluded.description, domain=excluded.domain, platform=excluded.platform,
       platform_icon=excluded.platform_icon, image=excluded.image, favicon=excluded.favicon, created_at=excluded.created_at,
       last_checked_at=excluded.last_checked_at, pinned=excluded.pinned, state=excluded.state, tags=excluded.tags,
       author=excluded.author, ignored=excluded.ignored, collection_id=excluded.collection_id,
       resurface_enabled=excluded.resurface_enabled, resurface_interval_idx=excluded.resurface_interval_idx,
       last_surfaced_at=excluded.last_surfaced_at, next_resurface_at=excluded.next_resurface_at,
       reminder_choice=excluded.reminder_choice, read_at=excluded.read_at, skip_resurface=excluded.skip_resurface,
       notification_id=excluded.notification_id, updated_at=excluded.updated_at, deleted_at=excluded.deleted_at`,
    [
      link.id, link.url, link.originalUrl ?? null, link.status, link.errorDetail ?? null, link.title,
      link.description, link.domain, link.platform ?? null, null, link.image ?? null, link.favicon ?? null,
      link.createdAt, link.lastCheckedAt ?? null, link.pinned ? 1 : 0, link.state ?? 'unread',
      JSON.stringify(link.tags ?? []), link.author ?? null, link.ignored ? 1 : 0, link.collectionId ?? null,
      link.resurfaceEnabled ? 1 : 0, link.resurfaceIntervalIdx ?? -1, link.lastSurfacedAt ?? null,
      link.nextResurfaceAt ?? null, link.reminderChoice ?? null, link.readAt ?? null, link.skipResurface ? 1 : 0,
      link.notificationId ?? null, link.updatedAt ?? nowIso(), link.deletedAt ?? null,
    ]
  );
  });
}

/** Upsert a collection received from the cloud. Does NOT touch the outbox. */
export async function applyRemoteCollection(col: Collection): Promise<void> {
  return withDb(async (db) => {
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

