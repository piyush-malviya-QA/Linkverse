# Share Feature + SQLite Migration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate persistence from `links.json` to SQLite, then wire Android share-sheet intents to auto-save links in the background with local push notifications.

**Architecture:** `expo-sqlite` replaces all `FileSystem` reads/writes via a `utils/db.ts` service layer. When a share intent fires, `shareHandler.ts` calls `autoSave(url)` (fire-and-forget) then `BackHandler.exitApp()` to return the user to the previous app instantly — the pipeline runs in the JS background thread and fires a local notification on completion.

**Tech Stack:** expo-sqlite (v14 async API), expo-notifications, react-native-share-menu (already installed), expo-router, TypeScript.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `utils/db.ts` | **Create** | SQLite open, schema, one-time migration from links.json, full CRUD |
| `utils/autoSave.ts` | **Create** | Background pipeline orchestrator + notification firing |
| `interfaces/interfaces.d.ts` | **Modify** | Add `platformIcon?: string` to `Link` |
| `app/_layout.tsx` | **Modify** | Call `initDb()`, request notification permission, handle notification taps |
| `app/(tabs)/index.tsx` | **Modify** | Read from `db.getLinks()`, write via `db.updateLink()` |
| `app/(tabs)/addlink.tsx` | **Modify** | Write via `db.saveLink()` instead of FileSystem |
| `app/links/[id].tsx` | **Modify** | Read/write via db CRUD |
| `utils/shareHandler.ts` | **Modify** | Replace navigation with `autoSave()` + `BackHandler.exitApp()` |

---

## Task 1: Install Dependencies

**Files:** `package.json` (modified by expo install)

- [ ] **Step 1: Install expo-sqlite and expo-notifications**

```bash
npx expo install expo-sqlite expo-notifications
```

Expected output: packages added to `package.json` and `package-lock.json`.

- [ ] **Step 2: Verify additions in package.json**

```bash
grep -E "expo-sqlite|expo-notifications" package.json
```

Expected: both lines appear in `dependencies`.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: install expo-sqlite and expo-notifications"
```

---

## Task 2: Create `utils/db.ts` — SQLite Service Layer

**Files:**
- Create: `utils/db.ts`

This is the foundation for all subsequent tasks. It opens the database, creates the schema, runs a one-time migration from `links.json`, and exposes all CRUD operations the app needs.

- [ ] **Step 1: Create `utils/db.ts`**

```typescript
import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link } from '../interfaces/interfaces';

const DB_NAME = 'linkverse.db';
const MIGRATION_KEY = 'db_migrated_v1';
const LEGACY_FILE_URI = FileSystem.documentDirectory + 'links.json';

let _db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync(DB_NAME);
  return _db;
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
      tags TEXT NOT NULL DEFAULT '[]'
    );
  `);

  await runMigration(db);
}

async function runMigration(db: SQLite.SQLiteDatabase): Promise<void> {
  const already = await AsyncStorage.getItem(MIGRATION_KEY);
  if (already === 'true') return;

  try {
    const info = await FileSystem.getInfoAsync(LEGACY_FILE_URI);
    if (info.exists) {
      const raw = await FileSystem.readAsStringAsync(LEGACY_FILE_URI);
      const links: Link[] = JSON.parse(raw);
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
    }
  } catch {
    // Migration failure is non-fatal — app works with empty db
  }

  await AsyncStorage.setItem(MIGRATION_KEY, 'true');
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
    pinned: row.pinned === 1,
    state: (row.state as Link['state']) ?? 'unread',
    tags: JSON.parse((row.tags as string) ?? '[]'),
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
    `INSERT INTO links
      (id, url, original_url, status, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    createdAt: 'created_at',
    pinned: 'pinned',
    state: 'state',
    tags: 'tags',
  };

  const setClauses: string[] = [];
  const values: unknown[] = [];

  for (const [key, col] of Object.entries(fieldMap)) {
    if (key in changes) {
      setClauses.push(`${col} = ?`);
      const val = changes[key as keyof Link];
      if (key === 'pinned') {
        values.push(val ? 1 : 0);
      } else if (key === 'tags') {
        values.push(JSON.stringify(val ?? []));
      } else {
        values.push(val ?? null);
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
```

- [ ] **Step 2: Commit**

```bash
git add utils/db.ts
git commit -m "feat: add SQLite db service with schema and links.json migration"
```

---

## Task 3: Update `Link` Interface

**Files:**
- Modify: `interfaces/interfaces.d.ts`

- [ ] **Step 1: Add `platformIcon` field to the Link interface**

In `interfaces/interfaces.d.ts`, add `platformIcon?: string;` after the `platform` line:

```typescript
export interface Link {
  id: string;
  url: string;
  originalUrl?: string;
  status: 'ok' | 'dead' | 'unknown';
  title: string;
  description: string;
  domain: string;
  platform?: string;
  platformIcon?: string;
  image?: string;
  favicon?: string;
  createdAt: string;
  pinned?: boolean;
  state?: 'unread' | 'archived';
  tags?: string[];
}
```

- [ ] **Step 2: Commit**

```bash
git add interfaces/interfaces.d.ts
git commit -m "feat: add platformIcon field to Link interface"
```

---

## Task 4: Update `app/_layout.tsx` — DB Init + Notifications

**Files:**
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Replace `app/_layout.tsx` with the following**

```typescript
import { Stack, router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import '../utils/polyfills';
import { setupDeepLinking } from '../utils/shareHandler';
import { initDb } from '../utils/db';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function requestNotificationPermission(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') {
    // Permission denied — notifications will not fire, save still works silently
  }
}

export default function RootLayout() {
  useEffect(() => {
    initDb().catch(() => {});
    requestNotificationPermission().catch(() => {});

    const responseSub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as {
        type: 'success' | 'duplicate' | 'failure';
        linkId?: string;
        sharedUrl?: string;
      };

      if (data.type === 'success') {
        router.push('/(tabs)/');
      } else if (data.type === 'duplicate' && data.linkId) {
        router.push(`/links/${data.linkId}`);
      } else if (data.type === 'failure' && data.sharedUrl) {
        router.push({
          pathname: '/(tabs)/addlink',
          params: { sharedUrl: data.sharedUrl },
        });
      }
    });

    const timer = setTimeout(() => {
      setupDeepLinking();
    }, 100);

    return () => {
      clearTimeout(timer);
      responseSub.remove();
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="links/[id]" options={{ headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
```

- [ ] **Step 2: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat: init SQLite db and notification permission on app startup"
```

---

## Task 5: Migrate `app/(tabs)/index.tsx` to SQLite

**Files:**
- Modify: `app/(tabs)/index.tsx`

Replace all `FileSystem` reads/writes with `db` calls. The polling mechanism (`setInterval` checking file modification time) is replaced by a simple refresh on focus.

- [ ] **Step 1: Replace the data-access layer in `index.tsx`**

Remove all imports of `expo-file-system` and the `FILE_URI` constant. Add the db imports. Replace `fetchLinks`, `saveLinks`, and `repingStaleLinks` with db-backed versions.

Replace from the top of the file down through the component's `useEffect`:

```typescript
import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinkCard, getSavedDay, getSavedAtLabel } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces';
import { checkLinkStatus } from '../../utils/linkChecker';
import { getLinks, updateLink } from '../../utils/db';
import { N } from '../../constants/theme';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function repingStaleLinks(links: LinkType[]): Promise<void> {
  const now = Date.now();
  const stale = links.filter(link => {
    const savedAt = link.createdAt ? new Date(link.createdAt).getTime() : 0;
    return (link.status ?? 'unknown') !== 'ok' || now - savedAt > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return;

  await Promise.all(
    stale.map(async link => {
      const { status } = await checkLinkStatus(link.url);
      if ((link.status ?? 'unknown') !== status) {
        await updateLink(link.id, { status });
      }
    })
  );
}
```

- [ ] **Step 2: Replace the component body data logic**

Replace the `fetchLinks`, `saveLinks`, `handleArchive`, `handleTogglePin`, `checkForUpdates` functions and the `useEffect` in `Index()`:

```typescript
export default function Index() {
  const [activeTab, setActiveTab] = useState<TabId>('all');
  const [links, setLinks] = useState<LinkType[]>([]);
  const isFocused = useIsFocused();

  const fetchLinks = async () => {
    try {
      const data = await getLinks();
      setLinks(data);
    } catch {
      setLinks([]);
    }
  };

  const handleArchive = async (id: string) => {
    try {
      const link = links.find(l => l.id === id);
      if (!link) return;
      const nextState = link.state === 'archived' ? 'unread' : 'archived';
      await updateLink(id, { state: nextState });
      setLinks(prev => prev.map(l => l.id === id ? { ...l, state: nextState } : l));
    } catch {
      Alert.alert('Error', 'Failed to update link');
    }
  };

  const handleTogglePin = async (id: string) => {
    try {
      const link = links.find(l => l.id === id);
      if (!link) return;
      const pinned = !link.pinned;
      await updateLink(id, { pinned });
      setLinks(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
    } catch {
      Alert.alert('Error', 'Failed to update link');
    }
  };

  useEffect(() => {
    if (isFocused) {
      fetchLinks();
      getLinks()
        .then(loaded => repingStaleLinks(loaded))
        .then(() => fetchLinks())
        .catch(() => {});
    }
  }, [isFocused]);

  // ... rest of component (getVisible, groups, listItems, render — unchanged)
```

- [ ] **Step 3: Verify the app compiles — run the dev server**

```bash
npx expo start --android
```

Expected: app loads, home screen shows existing links (migrated from links.json on first launch).

- [ ] **Step 4: Commit**

```bash
git add app/(tabs)/index.tsx
git commit -m "feat: migrate home screen from FileSystem to SQLite"
```

---

## Task 6: Migrate `app/(tabs)/addlink.tsx` to SQLite

**Files:**
- Modify: `app/(tabs)/addlink.tsx`

- [ ] **Step 1: Replace FileSystem imports with db imports**

At the top of `addlink.tsx`, remove:
```typescript
import * as FileSystem from 'expo-file-system';
```

Add:
```typescript
import { saveLink, findByUrl } from '../../utils/db';
```

- [ ] **Step 2: Replace the `handleSave` function**

Find and replace the entire `handleSave` function:

```typescript
const handleSave = async (link: Link, isAuto = false) => {
  try {
    const existing = await findByUrl(link.url);
    if (existing) {
      showSnack('This link already exists in your collection');
      setAutoSaveStatus('error');
      return;
    }

    await saveLink(link);

    if (isAuto) {
      setAutoSaveStatus('saved');
      setTimeout(() => {
        if (isMountedRef.current) {
          clearAll();
          router.push('/(tabs)');
        }
      }, 3000);
    } else {
      showSnack('Link saved!');
      clearAll();
      router.push('/(tabs)');
    }
  } catch {
    setAutoSaveStatus('error');
    showSnack('Failed to save link. Please try again.');
  }
};
```

- [ ] **Step 3: Update `analyzeUrl` to include `platformIcon` in the saved data**

In `analyzeUrl`, find the block that creates `newLinkData` and add `platformIcon`:

```typescript
const platformInfo = getPlatform(resolvedUrl);

const newLinkData: Partial<Link> = {
  id: await generateLinkId(),
  title: preview.title,
  description: preview.description,
  url: resolvedUrl,
  originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
  status,
  domain,
  platform: platformInfo?.name,
  platformIcon: platformInfo?.icon,
  image: preview.image || undefined,
  favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
  createdAt: new Date().toISOString(),
};
```

- [ ] **Step 4: Check `getPlatform` return type**

```bash
cat utils/getPlatform.ts
```

Confirm the function returns an object with `name` and `icon` (or similar). If the return shape differs, adjust the `platformIcon: platformInfo?.icon` line to match the actual property name.

- [ ] **Step 5: Commit**

```bash
git add app/(tabs)/addlink.tsx
git commit -m "feat: migrate add-link screen from FileSystem to SQLite"
```

---

## Task 7: Migrate `app/links/[id].tsx` to SQLite

**Files:**
- Modify: `app/links/[id].tsx`

- [ ] **Step 1: Replace FileSystem imports**

Remove:
```typescript
import * as FileSystem from 'expo-file-system';
```

Add:
```typescript
import { getLinkById, updateLink, deleteLink } from '../../utils/db';
```

Also remove the `FILE_URI` constant.

- [ ] **Step 2: Replace `fetchLink`**

```typescript
const fetchLink = useCallback(async () => {
  try {
    const found = await getLinkById(id as string);
    setLink(found);
  } catch {
    Alert.alert('Error', 'Could not load link details');
  } finally {
    setLoading(false);
  }
}, [id]);
```

- [ ] **Step 3: Replace `persistUpdate`**

```typescript
const persistUpdate = async (changes: Partial<Link>) => {
  if (!link) return;
  await updateLink(link.id, changes);
  setLink(prev => prev ? { ...prev, ...changes } : prev);
};
```

- [ ] **Step 4: Replace `handleTogglePin`**

```typescript
const handleTogglePin = async () => {
  if (!link) return;
  try {
    await persistUpdate({ pinned: !link.pinned });
  } catch {
    Alert.alert('Error', 'Failed to update');
  }
};
```

- [ ] **Step 5: Replace `handleToggleArchive`**

```typescript
const handleToggleArchive = async () => {
  if (!link) return;
  try {
    const nextState: Link['state'] = link.state === 'archived' ? 'unread' : 'archived';
    await persistUpdate({ state: nextState });
    router.back();
  } catch {
    Alert.alert('Error', 'Failed to update');
  }
};
```

- [ ] **Step 6: Replace `handleDelete`**

```typescript
const handleDelete = async () => {
  Alert.alert('Delete Link', 'Are you sure you want to delete this link?', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: async () => {
        try {
          await deleteLink(id as string);
          router.back();
        } catch {
          Alert.alert('Error', 'Failed to delete link');
        }
      },
    },
  ]);
};
```

- [ ] **Step 7: Commit**

```bash
git add app/links/[id].tsx
git commit -m "feat: migrate link detail screen from FileSystem to SQLite"
```

---

## Task 8: Create `utils/autoSave.ts` — Background Pipeline

**Files:**
- Create: `utils/autoSave.ts`

This is the core of the share feature. It runs the full metadata pipeline and fires the appropriate notification.

- [ ] **Step 1: Check `getPlatform` return type to confirm field names**

```bash
cat utils/getPlatform.ts
```

Note the exact names of the returned properties (e.g. `name`, `icon`). Use them in Step 2.

- [ ] **Step 2: Create `utils/autoSave.ts`**

```typescript
import * as Notifications from 'expo-notifications';
import { getLinkPreview } from 'link-preview-js';
import { resolveUrl } from './urlResolver';
import { checkLinkStatus } from './linkChecker';
import { resolveDNSHost } from './dnsResolver';
import { fetchOEmbed } from './oEmbed';
import { getPlatform } from './getPlatform';
import { generateLinkId } from './idGenerator';
import { findByUrl, saveLink } from './db';
import { Link } from '../interfaces/interfaces';

async function notify(
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title, body: body || undefined, data },
    trigger: null,
  });
}

export async function autoSave(sharedUrl: string): Promise<void> {
  try {
    // Duplicate check on raw shared URL
    const existingByShared = await findByUrl(sharedUrl);
    if (existingByShared) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByShared.id });
      return;
    }

    // Resolve redirects
    let resolvedUrl: string;
    let originalUrl: string;
    try {
      const resolved = await resolveUrl(sharedUrl);
      resolvedUrl = resolved.resolvedUrl;
      originalUrl = resolved.originalUrl;
    } catch {
      await notify('Failed to save', 'Could not resolve URL', {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    // Duplicate check on resolved URL (catches shortened URLs)
    const existingByResolved = await findByUrl(resolvedUrl);
    if (existingByResolved) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByResolved.id });
      return;
    }

    // Dead link check
    const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);
    if (status === 'dead') {
      await notify('Failed to save', 'Link appears to be dead', {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    // Metadata pipeline
    let preview = { title: 'Link', description: '', image: null as string | null };
    let favicon: string | null = null;

    const oEmbed = await fetchOEmbed(resolvedUrl);
    if (oEmbed) {
      preview = {
        title: oEmbed.title || 'Link',
        description: oEmbed.author ? `by ${oEmbed.author}` : '',
        image: oEmbed.thumbnail,
      };
    } else {
      try {
        const result = await Promise.race([
          getLinkPreview(resolvedUrl, {
            timeout: 5000,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
            followRedirects: 'follow',
            resolveDNSHost,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 10000)
          ),
        ]);
        if ('title' in result) {
          preview = {
            title: result.title || 'Link',
            description: result.description || '',
            image: result.images?.[0] || null,
          };
          favicon = result.favicons?.[0] || null;
        }
      } catch {
        // Proceed with default preview on error
      }
    }

    const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
    const platformInfo = getPlatform(resolvedUrl);

    const link: Link = {
      id: await generateLinkId(),
      url: resolvedUrl,
      originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
      status: isAuthGated ? 'unknown' : status,
      title: preview.title,
      description: preview.description,
      domain,
      platform: platformInfo?.name,
      platformIcon: platformInfo?.icon,
      image: preview.image || undefined,
      favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
      createdAt: new Date().toISOString(),
      state: 'unread',
      pinned: false,
      tags: [],
    };

    await saveLink(link);
    await notify('✓ Link saved', '', { type: 'success' });
  } catch {
    await notify('Failed to save', 'Something went wrong', {
      type: 'failure',
      sharedUrl,
    });
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add utils/autoSave.ts
git commit -m "feat: add autoSave background pipeline with local notifications"
```

---

## Task 9: Update `utils/shareHandler.ts` — Wire Share Intent to autoSave

**Files:**
- Modify: `utils/shareHandler.ts`

- [ ] **Step 1: Replace `handleSharedContent` in `shareHandler.ts`**

Remove the existing `handleSharedContent` function and replace with:

```typescript
import { BackHandler } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { autoSave } from './autoSave';

const processSharedUrl = (url: string): void => {
  // Fire-and-forget: pipeline runs in background, BackHandler returns user to previous app
  autoSave(url).catch(() => {});
  BackHandler.exitApp();
};
```

- [ ] **Step 2: Replace `setupShareIntents` to call `processSharedUrl`**

```typescript
export const setupShareIntents = () => {
  try {
    if (!ShareMenu) return;

    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (!shareMenuInstance || typeof shareMenuInstance.getInitialShare !== 'function') return;

    shareMenuInstance.getInitialShare((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
      if (url) processSharedUrl(url);
    });

    shareMenuInstance.addNewShareListener((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
      if (url) processSharedUrl(url);
    });
  } catch {
    // Share intents unavailable in this environment
  }
};
```

- [ ] **Step 3: Keep `setupDeepLinking` and `SharedContent` / other exports intact**

The `setupDeepLinking` function and the deep-link handler that navigates to `/(tabs)/addlink` can stay unchanged — those handle the `linkverse://` custom scheme (tap notification → open app → navigate). Remove the now-unused `handleSharedContent` export and the `navigateToAddLink` helper.

Full final file for reference:

```typescript
import { BackHandler } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { autoSave } from './autoSave';

let ShareMenu: any;
try {
  ShareMenu = require('react-native-share-menu'); // eslint-disable-line
} catch {
  ShareMenu = null;
}

const processSharedUrl = (url: string): void => {
  autoSave(url).catch(() => {});
  BackHandler.exitApp();
};

export const setupShareIntents = () => {
  try {
    if (!ShareMenu) return;

    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (!shareMenuInstance || typeof shareMenuInstance.getInitialShare !== 'function') return;

    shareMenuInstance.getInitialShare((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
      if (url) processSharedUrl(url);
    });

    shareMenuInstance.addNewShareListener((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
      if (url) processSharedUrl(url);
    });
  } catch {
    // Share intents unavailable in this environment
  }
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    const parsedUrl = Linking.parse(url);
    if (parsedUrl.scheme === 'linkverse' || parsedUrl.scheme === 'com.save.linkverse') {
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        const sharedUrl = parsedUrl.queryParams.url as string;
        setTimeout(() => {
          try {
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({ pathname: '/(tabs)/addlink', params: { sharedUrl } });
            }, 100);
          } catch {
            // Navigation failed
          }
        }, 200);
      }
    }
  };

  Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

  Linking.getInitialURL()
    .then(url => { if (url) handleDeepLink(url); })
    .catch(() => {});

  setupShareIntents();
};
```

- [ ] **Step 4: Commit**

```bash
git add utils/shareHandler.ts
git commit -m "feat: wire share intent to autoSave background pipeline"
```

---

## Task 10: Manual Verification

No automated test framework is set up. Verify each flow on a physical Android device using a development build (`expo run:android`).

- [ ] **Step 1: Build and install**

```bash
npx expo run:android
```

- [ ] **Step 2: Verify SQLite migration**

Open the app. Confirm all previously saved links from `links.json` appear on the home screen. If no prior links exist, add one via the Add Link screen and confirm it appears.

- [ ] **Step 3: Verify Add Link still works**

Paste a URL in the Add Link screen. Confirm the link saves and appears on the home screen. Confirm the link detail screen shows the correct data.

- [ ] **Step 4: Verify pin/archive/delete**

On the home screen, pin a link and confirm it appears in the Pinned tab. Archive a link and confirm it moves to the Archive tab. Delete a link from the detail screen and confirm it disappears from the list.

- [ ] **Step 5: Verify the share flow — app not running**

Close the app fully (swipe it away from recents). Open Chrome on the device, navigate to any URL. Tap Share → find Linkverse in the share sheet → tap it. Confirm:
- Linkverse opens briefly and disappears (returns to Chrome within ~1 second)
- A notification appears: "✓ Link saved"
- Opening Linkverse shows the link in the list

- [ ] **Step 6: Verify the share flow — app already running**

With Linkverse open and visible, switch to Chrome, share a different URL to Linkverse. Confirm:
- App moves to background
- Notification appears: "✓ Link saved"
- Tapping notification opens the home screen with the new link at the top

- [ ] **Step 7: Verify duplicate detection**

Share the same URL a second time. Confirm:
- Notification appears: "Already saved"
- Tapping the notification opens the link's detail screen

- [ ] **Step 8: Verify failure notification**

Share a URL that is dead (e.g., `https://httpstat.us/404`). Confirm:
- Notification appears: "Failed to save" with "Link appears to be dead" in the body
- Tapping the notification opens the Add Link screen with the URL pre-filled

- [ ] **Step 9: Final commit**

```bash
git add .
git commit -m "chore: share feature + SQLite migration complete"
```
