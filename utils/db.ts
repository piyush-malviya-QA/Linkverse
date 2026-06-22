import * as SQLite from 'expo-sqlite';
import type { SQLiteBindValue } from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, Collection } from '../interfaces/interfaces';
import { getDomain } from './urlUtils';
import { getFallbackThumbnail } from './imageValidator';

const DB_NAME = 'linkverse.db';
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

let _dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let _initPromise: Promise<boolean> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!_dbPromise) {
    _dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      return db;
    })();
  }
  return _dbPromise;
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
  return justRanV8;
  })();
  return _initPromise;
}

async function runMigration(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY);
  if (already === 'true') return;

  try {
    const info = await FileSystem.getInfoAsync(LEGACY_FILE_URI);
    if (info.exists) {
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
      });
    }
  } catch {
    // Migration failure is non-fatal — app works with empty db
  }

  await AsyncStorage.setItem(MIGRATION_KEY, 'true');
}

async function runMigrationV2(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V2);
  if (already === 'true') return;

  try {
    await db.execAsync('ALTER TABLE links ADD COLUMN last_checked_at TEXT;');
  } catch {
    // Column already exists — safe to ignore
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V2, 'true');
}

async function runMigrationV3(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V3);
  if (already === 'true') return;

  try {
    await db.execAsync('ALTER TABLE links ADD COLUMN author TEXT;');
  } catch {
    // Column already exists — safe to ignore
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V3, 'true');
}

async function runMigrationV4(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V4);
  if (already === 'true') return;

  try {
    await db.execAsync('ALTER TABLE links ADD COLUMN ignored INTEGER NOT NULL DEFAULT 0;');
  } catch {
    // Column already exists — safe to ignore
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V4, 'true');
}

async function runMigrationV5(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V5);
  if (already === 'true') return;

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

  await AsyncStorage.setItem(MIGRATION_KEY_V5, 'true');
}

async function runMigrationV6(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V6);
  if (already === 'true') return;

  try {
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
  } catch {
    // Seeding failure is non-fatal
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V6, 'true');
}

async function runMigrationV7(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V7);
  if (already === 'true') return;

  const columns = [
    'ALTER TABLE links ADD COLUMN resurface_enabled INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE links ADD COLUMN resurface_interval_idx INTEGER NOT NULL DEFAULT -1',
    'ALTER TABLE links ADD COLUMN last_surfaced_at TEXT',
    'ALTER TABLE links ADD COLUMN next_resurface_at TEXT',
    'ALTER TABLE links ADD COLUMN reminder_choice TEXT',
    'ALTER TABLE links ADD COLUMN read_at TEXT',
    'ALTER TABLE links ADD COLUMN skip_resurface INTEGER NOT NULL DEFAULT 0',
  ];

  for (const sql of columns) {
    try {
      await db.execAsync(sql);
    } catch {
      // Column already exists — safe to ignore
    }
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V7, 'true');
}

async function runMigrationV8(db: SQLite.SQLiteDatabase): Promise<boolean> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V8);
  if (already === 'true') return false;

  try {
    await db.execAsync('ALTER TABLE links ADD COLUMN notification_id TEXT;');
  } catch {
    // Column already exists — safe to ignore
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V8, 'true');
  return true;
}

async function runMigrationV9(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V9);
  if (already === 'true') return;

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

  await AsyncStorage.setItem(MIGRATION_KEY_V9, 'true');
}

async function runMigrationV10(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V10);
  if (already === 'true') return;

  try {
    await db.execAsync('ALTER TABLE links ADD COLUMN error_detail TEXT;');
  } catch {
    // Column already exists — safe to ignore
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V10, 'true');
}

async function runMigrationV11(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V11);
  if (already === 'true') return;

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

  await AsyncStorage.setItem(MIGRATION_KEY_V11, 'true');
}

async function runMigrationV12(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V12);
  if (already === 'true') return;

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

  await AsyncStorage.setItem(MIGRATION_KEY_V12, 'true');
}

async function runMigrationV13(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V13);
  if (already === 'true') return;

  try {
    await db.execAsync(
      `UPDATE links
       SET favicon = 'https://www.google.com/s2/favicons?domain=' || domain || '&sz=128'
       WHERE domain IS NOT NULL AND domain != '';`
    );
  } catch (err) {
    console.warn('[db][v13] favicon backfill failed:', err);
    return;
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V13, 'true');
}

async function runMigrationV14(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY_V14);
  if (already === 'true') return;

  try {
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
  } catch (err) {
    console.warn('[db][v14] domain canonicalization failed:', err);
    return;
  }

  await AsyncStorage.setItem(MIGRATION_KEY_V14, 'true');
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
  };
}

export async function getLinks(): Promise<Link[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM links ORDER BY created_at DESC'
  );
  return rows.map(rowToLink);
}

export async function getLinkById(id: string): Promise<Link | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE id = ?',
    [id]
  );
  return row ? rowToLink(row) : null;
}

export async function findByUrl(url: string): Promise<Link | null> {
  console.log('[findByUrl] ▶ querying:', url);
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE url = ? OR original_url = ?',
    [url, url]
  );
  const result = row ? rowToLink(row) : null;
  console.log('[findByUrl] ◀', result ? 'found: ' + result.id : 'not found');
  return result;
}

export async function saveLink(link: Link, _source: 'local' | 'remote' = 'local'): Promise<boolean> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO links
      (id, url, original_url, status, error_detail, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    ]
  );
  const inserted = (result.changes ?? 0) > 0;
  if (inserted && _source === 'local') {
    try { (await import('./yjs/syncMirror')).getSyncMirror().onLocalSave(link) } catch { /* sync not initialized */ }
  }
  return inserted;
}

export async function saveLinkWithDuplicateCheck(link: Link): Promise<{ success: boolean; duplicate: boolean }> {
  console.log('[saveLinkWithDuplicateCheck] ▶ saving:', link.url, '| id:', link.id);
  const db = await getDb();
  let outcome: { success: boolean; duplicate: boolean } = { success: false, duplicate: false };
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM links WHERE url = ? OR original_url = ?',
      [link.url, link.url]
    );
    if (existing) {
      console.log('[saveLinkWithDuplicateCheck] ✗ duplicate found:', existing.id);
      outcome = { success: false, duplicate: true };
      return;
    }
    const result = await db.runAsync(
      `INSERT INTO links
        (id, url, original_url, status, error_detail, title, description, domain,
         platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
         resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      ]
    );
    outcome = { success: (result.changes ?? 0) > 0, duplicate: false };
    console.log('[saveLinkWithDuplicateCheck] ✓ saved, changes:', result.changes);
  });
  // Mirror the new link into the Y.Doc so it syncs out to paired devices.
  // (saveLink does this at its own call site; this path needs it too.)
  if (outcome.success) {
    try { (await import('./yjs/syncMirror')).getSyncMirror().onLocalSave(link) } catch { /* sync not initialized */ }
  }
  return outcome;
}

export async function updateLink(id: string, changes: Partial<Link>): Promise<void> {
  const db = await getDb();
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
  values.push(id);
  await db.runAsync(`UPDATE links SET ${setClauses.join(', ')} WHERE id = ?`, values);
  try { (await import('./yjs/syncMirror')).getSyncMirror().onLocalUpdate(id, changes) } catch { /* sync not initialized */ }
}

export async function deleteLink(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM links WHERE id = ?', [id]);
  try { (await import('./yjs/syncMirror')).getSyncMirror().onLocalDelete(id) } catch { /* sync not initialized */ }
}

export async function deleteLinks(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(`DELETE FROM links WHERE id IN (${placeholders})`, ids);
  // Mirror each deletion into the Y.Doc so bulk deletes sync out too.
  try {
    const mirror = (await import('./yjs/syncMirror')).getSyncMirror();
    for (const id of ids) mirror.onLocalDelete(id);
  } catch { /* sync not initialized */ }
}

export async function getCollectionById(id: string): Promise<Collection | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM collections WHERE id = ?',
    [id]
  );
  if (!row) return null;
  return {
    id: row.id as string,
    name: row.name as string,
    color: (row.color as string) ?? undefined,
    sortOrder: row.sort_order as number,
    createdAt: row.created_at as string,
  };
}

export async function getCollections(): Promise<Collection[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM collections ORDER BY sort_order ASC, created_at DESC'
  );
  return rows.map(row => ({
    id: row.id as string,
    name: row.name as string,
    color: (row.color as string) ?? undefined,
    sortOrder: row.sort_order as number,
    createdAt: row.created_at as string,
  }));
}

export async function createCollection(name: string, color?: string): Promise<Collection> {
  const db = await getDb();
  const id = `col_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();
  const maxSort = await db.getFirstAsync<{ m: number }>(
    'SELECT MAX(sort_order) as m FROM collections'
  );
  const sortOrder = (maxSort?.m ?? -1) + 1;
  await db.runAsync(
    'INSERT INTO collections (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, name.trim(), color ?? null, sortOrder, createdAt]
  );
  const collection = { id, name: name.trim(), color, sortOrder, createdAt };
  try { (await import('./yjs/syncMirror')).getSyncMirror().onLocalCollectionCreate(collection) } catch { /* sync not initialized */ }
  return collection;
}

export async function updateCollection(id: string, changes: Partial<Collection>): Promise<void> {
  const db = await getDb();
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
  if (setClauses.length === 0) return;
  values.push(id);
  await db.runAsync(`UPDATE collections SET ${setClauses.join(', ')} WHERE id = ?`, values);
}

export async function deleteCollection(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE links SET collection_id = NULL WHERE collection_id = ?', [id]);
  await db.runAsync('DELETE FROM collections WHERE id = ?', [id]);
}

export async function getDistinctTags(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tags: string }>(
    "SELECT DISTINCT tags FROM links WHERE tags IS NOT NULL AND tags != '' AND tags != '[]'"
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
}

export async function searchLinks(query: string): Promise<Link[]> {
  const db = await getDb();
  const trimmed = query.trim();
  if (!trimmed) return getLinks();

  try {
    const rows = await db.getAllAsync<Record<string, unknown>>(
      `SELECT l.* FROM links l
       INNER JOIN links_fts f ON f.rowid = l.rowid
       WHERE links_fts MATCH ?
       ORDER BY rank, l.created_at DESC`,
      [trimmed]
    );
    if (rows.length > 0) return rows.map(rowToLink);
  } catch {
    // FTS5 not available, fall back to LIKE
  }

  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links WHERE title LIKE ? ORDER BY created_at DESC`,
    [`%${trimmed}%`]
  );
  return rows.map(rowToLink);
}

export async function getDistinctDomains(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ domain: string }>(
    "SELECT DISTINCT domain FROM links WHERE domain IS NOT NULL AND domain != '' ORDER BY domain ASC"
  );
  return rows.map(r => r.domain).filter(Boolean);
}

export async function getEligibleResurfaceLinks(now: Date): Promise<Link[]> {
  const db = await getDb();
  const nowIso = now.toISOString();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE resurface_enabled = 1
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
}

export async function getLinksWithPendingResurface(now: string): Promise<Link[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE resurface_enabled = 1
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
}

export async function getLinksSavedOnDay(targetDate: Date): Promise<Link[]> {
  const db = await getDb();
  const targetDay = targetDate.toISOString().split('T')[0];
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM links
     WHERE DATE(created_at) = ?
       AND state != 'archived'
     ORDER BY created_at DESC`,
    [targetDay]
  );
  return rows.map(rowToLink).filter(link => {
    if (link.status === 'dead' && !link.ignored) return false;
    return true;
  });
}

