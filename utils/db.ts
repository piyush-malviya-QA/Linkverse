import * as SQLite from 'expo-sqlite';
import type { SQLiteBindValue } from 'expo-sqlite';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link } from '../interfaces/interfaces';

const DB_NAME = 'linkverse.db';
const MIGRATION_KEY = 'db_migrated_v1';
const MIGRATION_KEY_V2 = 'db_migrated_v2';
const MIGRATION_KEY_V3 = 'db_migrated_v3';
const MIGRATION_KEY_V4 = 'db_migrated_v4';
const LEGACY_FILE_URI = FileSystem.documentDirectory + 'links.json';

let _dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!_dbPromise) {
    _dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      return db;
    })();
  }
  return _dbPromise;
}

export async function initDb(): Promise<void> {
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
              link.platformIcon ?? null,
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
    platformIcon: (row.platform_icon as string) ?? undefined,
    image: (row.image as string) ?? undefined,
    favicon: (row.favicon as string) ?? undefined,
    createdAt: row.created_at as string,
    lastCheckedAt: (row.last_checked_at as string) ?? undefined,
    pinned: row.pinned === 1,
    state: (row.state as Link['state']) ?? 'unread',
    tags: JSON.parse((row.tags as string) ?? '[]'),
    author: (row.author as string) ?? undefined,
    ignored: row.ignored === 1,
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
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM links WHERE url = ? OR original_url = ?',
    [url, url]
  );
  return row ? rowToLink(row) : null;
}

export async function saveLink(link: Link): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO links
      (id, url, original_url, status, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      link.id,
      link.url,
      link.originalUrl ?? null,
      link.status,
      link.title,
      link.description,
      link.domain,
      link.platform ?? null,
      link.platformIcon ?? null,
      link.image ?? null,
      link.favicon ?? null,
      link.createdAt,
      link.pinned ? 1 : 0,
      link.state ?? 'unread',
      JSON.stringify(link.tags ?? []),
      link.author ?? null,
      link.ignored ? 1 : 0,
    ]
  );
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
    platformIcon: 'platform_icon',
    image: 'image',
    favicon: 'favicon',
    lastCheckedAt: 'last_checked_at',
    pinned: 'pinned',
    state: 'state',
    tags: 'tags',
    author: 'author',
    ignored: 'ignored',
  };

  const setClauses: string[] = [];
  const values: SQLiteBindValue[] = [];

  for (const [key, col] of Object.entries(fieldMap)) {
    if (key in changes) {
      setClauses.push(`${col} = ?`);
      const val = changes[key as keyof Link];
      if (key === 'pinned' || key === 'ignored') {
        values.push(val ? 1 : 0);
      } else if (key === 'tags') {
        values.push(JSON.stringify(val ?? []));
      } else {
        values.push((val ?? null) as SQLiteBindValue);
      }
    }
  }

  if (setClauses.length === 0) return;
  values.push(id);
  await db.runAsync(`UPDATE links SET ${setClauses.join(', ')} WHERE id = ?`, values);
}

export async function deleteLink(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM links WHERE id = ?', [id]);
}

export async function deleteLinks(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(`DELETE FROM links WHERE id IN (${placeholders})`, ids);
}
