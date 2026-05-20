# Background Notifications, Reminders & Dead Link Checks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-link reminder notifications, fix dead link notification UX, consolidate dead link check logic, add user settings, and reorganize navigation into a hamburger drawer.

**Architecture:** Three new utilities (`sanitizeText.ts`, `linkCheckerScheduler.ts`, `notificationScheduler.ts`) form the foundation. The background task and home screen both use the unified `checkStaleLinks`. Per-link reminders use `expo-notifications` date triggers scheduled at save time. Settings screen with AsyncStorage-backed toggles. Drawer navigation wraps the tab layout.

**Tech Stack:** expo-notifications, expo-background-task, expo-task-manager, expo-router, react-native, react-native-paper, AsyncStorage, TypeScript

---

### Task 1: Create `utils/sanitizeText.ts` — HTML entity decoder

**Files:**
- Create: `utils/sanitizeText.ts`

- [ ] **Step 1: Write the file**

```typescript
const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#x27;': "'",
  '&apos;': "'",
};

const ENTITY_RE = /&(?:amp|lt|gt|quot|#039|#x27|apos);/g;

export function decodeHtmlEntities(text: string): string {
  if (!text || text.indexOf('&') === -1) return text;
  return text.replace(ENTITY_RE, match => ENTITY_MAP[match] ?? match);
}
```

- [ ] **Step 2: Verify the file exists**

```bash
ls utils/sanitizeText.ts
```

- [ ] **Step 3: Commit**

```bash
git add utils/sanitizeText.ts
git commit -m "feat: add sanitizeText utility for HTML entity decoding"
```

---

### Task 2: Sanitize HTML entities at save time in `utils/linkPreview.ts`

**Files:**
- Modify: `utils/linkPreview.ts:102-138`

- [ ] **Step 1: Add import**

In `utils/linkPreview.ts`, find all existing imports near the top and add:

```typescript
import { decodeHtmlEntities } from './sanitizeText';
```

- [ ] **Step 2: Decode title and description in `extractWithRegex`**

Replace lines 106 and 110 in `extractWithRegex()`:

Change line 106 from:
```typescript
    title = ogTitle[1].trim();
```
to:
```typescript
    title = decodeHtmlEntities(ogTitle[1].trim());
```

Change line 110 from:
```typescript
      title = titleTag[1].trim().replace(/\s+/g, ' ');
```
to:
```typescript
      title = decodeHtmlEntities(titleTag[1].trim().replace(/\s+/g, ' '));
```

Change line 117 from:
```typescript
    description = ogDesc[1].trim();
```
to:
```typescript
    description = decodeHtmlEntities(ogDesc[1].trim());
```

Change line 121 from:
```typescript
      description = metaDesc[1].trim();
```
to:
```typescript
      description = decodeHtmlEntities(metaDesc[1].trim());
```

- [ ] **Step 3: Verify the regex line numbers match exactly**

```bash
grep -n 'ogTitle\[1\]\.trim()' utils/linkPreview.ts
grep -n 'titleTag\[1\]\.trim()' utils/linkPreview.ts
grep -n 'ogDesc\[1\]\.trim()' utils/linkPreview.ts
grep -n 'metaDesc\[1\]\.trim()' utils/linkPreview.ts
```

Expected output showing the lines with `.trim()` to confirm correct match targets.

- [ ] **Step 4: Commit**

```bash
git add utils/linkPreview.ts
git commit -m "feat: decode HTML entities in link preview titles and descriptions at save time"
```

---

### Task 3: Sanitize HTML entities at display time in `components/LinkCard.tsx`

**Files:**
- Modify: `components/LinkCard.tsx:70-76`

- [ ] **Step 1: Add import**

In `components/LinkCard.tsx`, add among existing imports:

```typescript
import { decodeHtmlEntities } from '../utils/sanitizeText';
```

- [ ] **Step 2: Decode title in render**

Change line 75 from:
```tsx
              {link.title}
```
to:
```tsx
              {decodeHtmlEntities(link.title)}
```

- [ ] **Step 3: Commit**

```bash
git add components/LinkCard.tsx
git commit -m "feat: decode HTML entities in LinkCard title at display time"
```

---

### Task 4: Add `notificationId` to the `Link` interface

**Files:**
- Modify: `interfaces/interfaces.d.ts:27-28`

- [ ] **Step 1: Add the field**

Add after line 27 (`skipResurface?: boolean;`):

```typescript
  notificationId?: string;
```

The final `Link` interface should end with:

```typescript
  skipResurface?: boolean;
  notificationId?: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add interfaces/interfaces.d.ts
git commit -m "feat: add notificationId field to Link interface"
```

---

### Task 5: V8 database migration + new DB helpers in `utils/db.ts`

**Files:**
- Modify: `utils/db.ts`

- [ ] **Step 1: Add MIGRATION_KEY_V8 constant**

After line 14 (`const MIGRATION_KEY_V7 = 'db_migrated_v7';`), add:

```typescript
const MIGRATION_KEY_V8 = 'db_migrated_v8';
```

- [ ] **Step 2: Write the `runMigrationV8` function**

Insert after the closing `}` of `runMigrationV7` (after line 238):

```typescript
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
```

Note: returns `true` if migration was freshly applied (to signal catch-up needed), `false` if already migrated.

- [ ] **Step 3: Call `runMigrationV8` in `initDb`**

Find the migration call chain in `initDb()` (around line 96-120). After the call to `runMigrationV7`, add:

```typescript
  const justRanV8 = await runMigrationV8(db);
```

Store the result to pass to the caller. Modify `initDb` to return this value. Change the function signature and usage:

Find the `initDb` function's inner `_initPromise` resolution. It currently doesn't return a value. Wrap the return so it returns `justRanV8`:

```typescript
export async function initDb(): Promise<boolean> {
```

And at the end of the async block, return `justRanV8`:

```typescript
  return justRanV8;
```

- [ ] **Step 4: Add `notificationId` to `rowToLink`**

In `rowToLink()` (line 240-268), after line 267 (`skipResurface: row.skip_resurface === 1,`), add:

```typescript
    notificationId: (row.notification_id as string) ?? undefined,
```

- [ ] **Step 5: Add `notification_id` to the `fieldMap` in `updateLink`**

In `updateLink()` (line 383-434), add to the `fieldMap` after `skipResurface: 'skip_resurface',` (line 409):

```typescript
    notificationId: 'notification_id',
```

`notificationId` is a string, so the generic `else` branch at line 425 (`values.push((val ?? null) as SQLiteBindValue)`) handles it correctly — no extra type coercion needed.

- [ ] **Step 6: Add `notification_id` to `saveLink` INSERT**

In `saveLink()` (line 297-332), add `notification_id` to both the column list and VALUES placeholders:

Change line 301-303 from:
```typescript
    `INSERT OR IGNORE INTO links
      (id, url, original_url, status, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
```

to:
```typescript
    `INSERT OR IGNORE INTO links
      (id, url, original_url, status, title, description, domain,
       platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
       resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
```

Add `link.notificationId ?? null` to the values array after `link.skipResurface ? 1 : 0` (after line 328):

```typescript
      link.notificationId ?? null,
```

- [ ] **Step 7: Add `notification_id` to `saveLinkWithDuplicateCheck` INSERT**

Same changes as Step 6 but in the `saveLinkWithDuplicateCheck` function at lines 347-351 and 351-376.

Change the column list (lines 347-350):
```typescript
        `INSERT INTO links
          (id, url, original_url, status, title, description, domain,
           platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
           resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
```

to:
```typescript
        `INSERT INTO links
          (id, url, original_url, status, title, description, domain,
           platform, platform_icon, image, favicon, created_at, pinned, state, tags, author, ignored, collection_id,
           resurface_enabled, resurface_interval_idx, reminder_choice, next_resurface_at, skip_resurface, notification_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
```

Add `link.notificationId ?? null` to the values array after `link.skipResurface ? 1 : 0` (after line 375):

```typescript
        link.notificationId ?? null,
```

- [ ] **Step 8: Add `getLinksWithPendingResurface` function**

After `getEligibleResurfaceLinks` (after line 555), add:

```typescript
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
```

- [ ] **Step 9: Commit**

```bash
git add utils/db.ts
git commit -m "feat: add V8 migration for notification_id column, update rowToLink/saveLink/updateLink, add getLinksWithPendingResurface"
```

---

### Task 6: Create `utils/notificationScheduler.ts` — Per-link reminder scheduler

**Files:**
- Create: `utils/notificationScheduler.ts`

- [ ] **Step 1: Write the file**

```typescript
import * as Notifications from 'expo-notifications';
import { Link } from '../interfaces/interfaces';
import { updateLink } from './db';

const MAX_PENDING = 60;

export async function scheduleLinkReminder(link: Link): Promise<string | null> {
  if (!link.nextResurfaceAt) return null;

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Time to read',
        body: link.title.length > 100
          ? link.title.slice(0, 97) + '...'
          : link.title,
        data: { type: 'reminder', linkId: link.id },
      },
      trigger: {
        type: 'date',
        date: new Date(link.nextResurfaceAt),
      },
    });

    if (link.id) {
      await updateLink(link.id, { notificationId });
    }

    return notificationId;
  } catch (error) {
    console.warn('Failed to schedule reminder notification:', (error as Error).message);
    return null;
  }
}

export async function cancelLinkReminder(link: Link): Promise<void> {
  if (!link.notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(link.notificationId);
  } catch (error) {
    console.warn('Failed to cancel reminder notification:', (error as Error).message);
  }
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.warn('Failed to cancel all reminders:', (error as Error).message);
  }
}

export async function rescheduleOnIntervalAdvance(
  link: Link,
  newNextAt: Date,
): Promise<string | null> {
  await cancelLinkReminder(link);
  const updated: Link = { ...link, nextResurfaceAt: newNextAt.toISOString(), notificationId: undefined };
  return scheduleLinkReminder(updated);
}

export async function scheduleCatchupForExistingLinks(
  links: Link[],
): Promise<void> {
  const capped = links.slice(0, MAX_PENDING);
  let scheduled = 0;

  for (const link of capped) {
    const notifId = await scheduleLinkReminder(link);
    if (notifId) {
      scheduled++;
    }
  }

  if (scheduled > 0) {
    console.log(`[Catch-up] Scheduled ${scheduled} reminder notifications for existing links`);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add utils/notificationScheduler.ts
git commit -m "feat: add notificationScheduler utility for per-link reminder notifications"
```

---

### Task 7: Create `utils/linkCheckerScheduler.ts` — Unified stale link checker

**Files:**
- Create: `utils/linkCheckerScheduler.ts`

- [ ] **Step 1: Write the file**

```typescript
import { getLinks, updateLink } from './db';
import { checkUrlStatus } from './urlResolver';
import * as Notifications from 'expo-notifications';
import { Link } from '../interfaces/interfaces';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 5;
const INITIAL_DELAY_MS = 1000;
const BACKOFF_MULTIPLIER = 2;

const LAST_CHECK_BATCH_KEY = 'last_check_batch';

export async function checkStaleLinks(options: {
  now: Date;
  deadlineMs: number;
  notifyOnDead: boolean;
}): Promise<{ deadCount: number; totalChecked: number }> {
  const { now, deadlineMs, notifyOnDead } = options;

  const lastBatchRaw = await AsyncStorage.getItem(LAST_CHECK_BATCH_KEY);
  if (lastBatchRaw) {
    const lastBatch = new Date(lastBatchRaw).getTime();
    if (now.getTime() - lastBatch < 30_000) {
      return { deadCount: 0, totalChecked: 0 };
    }
  }

  await AsyncStorage.setItem(LAST_CHECK_BATCH_KEY, now.toISOString());

  const links = await getLinks();
  const deadline = now.getTime() + deadlineMs;

  const stale = links.filter(link => {
    if (link.ignored) return false;
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now.getTime() - lastChecked > SEVEN_DAYS_MS;
  });

  if (stale.length === 0) return { deadCount: 0, totalChecked: 0 };

  let newDeadCount = 0;
  let totalChecked = 0;
  let delayMs = INITIAL_DELAY_MS;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;

    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        try {
          const { status } = await checkUrlStatus(link.url);
          const lastCheckedAt = new Date().toISOString();
          const changes: Partial<Link> = { lastCheckedAt };
          if ((link.status ?? 'unknown') !== status) changes.status = status;
          if (status === 'dead' && link.status !== 'dead') newDeadCount++;
          totalChecked++;
          await updateLink(link.id, changes);
        } catch (error) {
          console.error('Failed to check link:', link.id, error);
        }
      })
    );

    if (i + BATCH_SIZE < stale.length) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
      delayMs *= BACKOFF_MULTIPLIER;
    }
  }

  if (notifyOnDead && newDeadCount > 0) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Links went dead',
        body: `${newDeadCount} link${newDeadCount > 1 ? 's' : ''} you saved ${newDeadCount > 1 ? 'are' : 'is'} no longer reachable.`,
        data: { type: 'deadLinks', count: newDeadCount },
      },
      trigger: null,
    });
  }

  return { deadCount: newDeadCount, totalChecked };
}
```

- [ ] **Step 2: Commit**

```bash
git add utils/linkCheckerScheduler.ts
git commit -m "feat: add unified linkCheckerScheduler with exponential backoff and overlap guard"
```

---

### Task 8: Update `utils/backgroundLinkChecker.ts` — Use shared checker, remove generic nudge, add settings

**Files:**
- Modify: `utils/backgroundLinkChecker.ts`

- [ ] **Step 1: Update imports**

Replace the current imports with:

```typescript
import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkStaleLinks } from './linkCheckerScheduler';
```

Removed: `Notifications`, `getLinks`, `updateLink`, `getEligibleResurfaceLinks`, `checkUrlStatus`, `Link`.

- [ ] **Step 2: Remove `repingStaleLinks` function**

Delete lines 13-52 (the entire `repingStaleLinks` function).

- [ ] **Step 3: Remove `SEVEN_DAYS_MS` and `DEADLINE_OFFSET_MS` constants**

Delete lines 10-11.

- [ ] **Step 4: Rewrite `backgroundTask` function**

Replace lines 54-105 with:

```typescript
async function backgroundTask(): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    const bgChecksEnabled = await AsyncStorage.getItem('settings_bg_checks_enabled');
    if (bgChecksEnabled === 'false') {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const deadNotifEnabled = await AsyncStorage.getItem('settings_deadlink_notifications_enabled');
    const notifyOnDead = deadNotifEnabled !== 'false';

    await checkStaleLinks({
      now: new Date(),
      deadlineMs: 25_000,
      notifyOnDead,
    });

    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.error('Background task error:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}
```

- [ ] **Step 5: Keep `registerBackgroundTask` and `unregisterBackgroundTask` unchanged**

Lines 107-117 remain as-is.

- [ ] **Step 6: Commit**

```bash
git add utils/backgroundLinkChecker.ts
git commit -m "refactor: use shared checkStaleLinks in background task, remove generic resurface nudge, add settings support"
```

---

### Task 9: Update `utils/resurfaceEngine.ts` — Wire notification scheduling to advanceInterval and handleSkipResurface

**Files:**
- Modify: `utils/resurfaceEngine.ts`

- [ ] **Step 1: No direct imports needed**

The resurface engine itself doesn't call the notification scheduler — it returns data that callers use. But per spec, `advanceInterval` and `handleSkipResurface` should trigger scheduling. Since these are pure functions returning `Partial<Link>` objects, the notification calls happen in the callers (`links/[id].tsx`). No changes needed in `resurfaceEngine.ts` itself — the notification wiring goes in Task 17.

- [ ] **Step 2: Mark as complete** (no changes needed)

This file's pure functions are already correct. The notification integration happens in the calling components (Task 17).

- [ ] **Step 3: Commit** (skip — no changes)

---

### Task 10: Update `app/_layout.tsx` — Notification handlers, settings route, post-update catch-up

**Files:**
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Add import for catch-up dependencies**

Add after the existing `import { registerBackgroundTask }` (line 13):

```typescript
import { scheduleCatchupForExistingLinks } from '../utils/notificationScheduler';
import { getLinksWithPendingResurface } from '../utils/db';
```

- [ ] **Step 2: Add `deadLinks` and `reminder` cases to notification response listener**

The listener is at lines 83-103. After the `resurface` case (line 101), add:

```typescript
      } else if (data.type === 'reminder' && data.linkId) {
        router.push(`/links/${data.linkId}`);
      } else if (data.type === 'deadLinks') {
        router.push('/deadlinks');
```

Also update the data type union at line 85 to include the new types:

Change line 85 from:
```typescript
        type: 'success' | 'duplicate' | 'failure' | 'resurface';
```
to:
```typescript
        type: 'success' | 'duplicate' | 'failure' | 'resurface' | 'reminder' | 'deadLinks';
```

- [ ] **Step 3: Add post-update catch-up call**

In the `useEffect` at lines 75-116, after `initDb()` succeeds, add catch-up. The `initDb` now returns `boolean` (whether V8 just ran). Update the call:

Change line 76-78 from:
```typescript
    initDb().catch(err => {
      console.error('[RootLayout] DB init failed:', err);
      setDbInitError(err instanceof Error ? err.message : 'Database initialization failed');
    });
```
to:
```typescript
    initDb().then(async (justRanV8) => {
      if (justRanV8) {
        try {
          const now = new Date().toISOString();
          const pendingLinks = await getLinksWithPendingResurface(now);
          if (pendingLinks.length > 0) {
            await scheduleCatchupForExistingLinks(pendingLinks);
          }
        } catch (e) {
          console.warn('Catch-up scheduling failed:', e);
        }
      }
    }).catch(err => {
      console.error('[RootLayout] DB init failed:', err);
      setDbInitError(err instanceof Error ? err.message : 'Database initialization failed');
    });
```

- [ ] **Step 4: Add settings screen to Stack navigator**

After line 145 (`<Stack.Screen name="addlink" options={{ headerShown: false }} />`), add:

```tsx
          <Stack.Screen name="settings" options={{ headerShown: false }} />
```

- [ ] **Step 5: Also update the DB retry handler**

The retry button at lines 128-133 also calls `initDb()`. Update the `.catch` to handle the return type:

Change:
```tsx
              initDb().catch(err => {
```
to:
```tsx
              initDb().then(() => {}).catch(err => {
```

- [ ] **Step 6: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat: add deadLinks and reminder notification handlers, settings route, post-update catch-up"
```

---

### Task 11: Create `components/SettingsRow.tsx` — Reusable settings row

**Files:**
- Create: `components/SettingsRow.tsx`

- [ ] **Step 1: Write the file**

```tsx
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

export interface SettingsRowProps {
  label: string;
  description?: string;
  value: boolean;
  onToggle: () => void;
  type?: 'toggle' | 'picker';
  pickerLabel?: string;
  pickerIcon?: keyof typeof Ionicons.glyphMap;
  onPickerPress?: () => void;
}

export function SettingsRow({
  label,
  description,
  value,
  onToggle,
  type = 'toggle',
  pickerLabel,
  pickerIcon = 'ellipsis-horizontal',
  onPickerPress,
}: SettingsRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.labelCol}>
        <Text style={styles.label}>{label}</Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>
      {type === 'toggle' ? (
        <Switch
          value={value}
          onValueChange={onToggle}
          trackColor={{ false: N.rule, true: N.accent }}
          thumbColor={value ? '#ffffff' : '#f4f3f4'}
        />
      ) : (
        <TouchableOpacity style={styles.picker} onPress={onPickerPress} activeOpacity={0.7}>
          <Ionicons name={pickerIcon} size={16} color={N.inkMuted} />
          <Text style={styles.pickerLabel}>{pickerLabel}</Text>
          <Ionicons name="chevron-forward" size={16} color={N.inkFaint} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  labelCol: {
    flex: 1,
    marginRight: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: N.ink,
  },
  description: {
    fontSize: 13,
    color: N.inkMuted,
    marginTop: 3,
    lineHeight: 18,
  },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: N.bg,
  },
  pickerLabel: {
    fontSize: 14,
    color: N.inkMuted,
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add components/SettingsRow.tsx
git commit -m "feat: add SettingsRow component with toggle and picker modes"
```

---

### Task 12: Create `app/settings.tsx` — Settings screen

**Files:**
- Create: `app/settings.tsx`

- [ ] **Step 1: Write the file**

```tsx
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { N } from '../constants/theme';
import { SettingsRow } from '../components/SettingsRow';
import { registerBackgroundTask, unregisterBackgroundTask } from '../utils/backgroundLinkChecker';
import { cancelAllReminders } from '../utils/notificationScheduler';
import { useResponsiveSize } from '../utils/responsive';

const REMINDER_OPTIONS = [
  { key: 'tomorrow', emoji: '☀️', label: 'Tomorrow' },
  { key: '1week',   emoji: '📅', label: '1 week' },
  { key: '1month',  emoji: '🚩', label: '1 month' },
  { key: 'none',    emoji: '⊘',  label: 'None' },
] as const;

export default function Settings() {
  const { insets } = useResponsiveSize();

  const [bgChecks, setBgChecks] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);
  const [deadNotif, setDeadNotif] = useState(true);
  const [defaultReminder, setDefaultReminder] = useState('tomorrow');
  const [defaultIgnore, setDefaultIgnore] = useState(false);

  useEffect(() => {
    (async () => {
      setBgChecks((await AsyncStorage.getItem('settings_bg_checks_enabled')) !== 'false');
      setResurfaceReminders((await AsyncStorage.getItem('settings_resurface_reminders_enabled')) !== 'false');
      setDeadNotif((await AsyncStorage.getItem('settings_deadlink_notifications_enabled')) !== 'false');
      const reminder = await AsyncStorage.getItem('settings_default_reminder');
      if (reminder) setDefaultReminder(reminder);
      setDefaultIgnore((await AsyncStorage.getItem('settings_default_ignore_private')) === 'true');
    })();
  }, []);

  const handleBgChecksToggle = async (val: boolean) => {
    setBgChecks(val);
    await AsyncStorage.setItem('settings_bg_checks_enabled', val ? 'true' : 'false');
    if (val) {
      await registerBackgroundTask();
    } else {
      await unregisterBackgroundTask();
      await cancelAllReminders();
      await AsyncStorage.setItem('settings_resurface_reminders_enabled', 'false');
      setResurfaceReminders(false);
    }
  };

  const handleResurfaceToggle = async (val: boolean) => {
    setResurfaceReminders(val);
    await AsyncStorage.setItem('settings_resurface_reminders_enabled', val ? 'true' : 'false');
    if (!val) {
      await cancelAllReminders();
    }
  };

  const handleDeadNotifToggle = async (val: boolean) => {
    setDeadNotif(val);
    await AsyncStorage.setItem('settings_deadlink_notifications_enabled', val ? 'true' : 'false');
  };

  const cycleDefaultReminder = async () => {
    const currentIdx = REMINDER_OPTIONS.findIndex(o => o.key === defaultReminder);
    const nextIdx = (currentIdx + 1) % REMINDER_OPTIONS.length;
    const next = REMINDER_OPTIONS[nextIdx];
    setDefaultReminder(next.key);
    await AsyncStorage.setItem('settings_default_reminder', next.key);
  };

  const handleDefaultIgnoreToggle = async (val: boolean) => {
    setDefaultIgnore(val);
    await AsyncStorage.setItem('settings_default_ignore_private', val ? 'true' : 'false');
  };

  const currentReminder = REMINDER_OPTIONS.find(o => o.key === defaultReminder);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="arrow-back" size={22} color={N.inkMuted} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.closeBtn} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <Text style={styles.sectionHeader}>Background & Checks</Text>

        <SettingsRow
          label="Background link checks"
          description="Periodically check saved links for dead URLs"
          value={bgChecks}
          onToggle={() => handleBgChecksToggle(!bgChecks)}
        />

        <SettingsRow
          label="Resurface reminders"
          description="Get notified when it's time to read saved links"
          value={resurfaceReminders}
          onToggle={() => handleResurfaceToggle(!resurfaceReminders)}
        />

        <SettingsRow
          label="Dead link notifications"
          description="Alert me when a saved link goes dead"
          value={deadNotif}
          onToggle={() => handleDeadNotifToggle(!deadNotif)}
        />

        <Text style={[styles.sectionHeader, { marginTop: 24 }]}>Save Defaults</Text>

        <SettingsRow
          label="Default reminder"
          description="Pre-filled reminder choice when saving new links"
          value={false}
          onToggle={() => {}}
          type="picker"
          pickerLabel={`${currentReminder?.emoji} ${currentReminder?.label}`}
          onPickerPress={cycleDefaultReminder}
        />

        <SettingsRow
          label="Ignore private URLs by default"
          description="Auto-ignore localhost, 192.168, and internal URLs"
          value={defaultIgnore}
          onToggle={() => handleDefaultIgnoreToggle(!defaultIgnore)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '600', color: N.ink },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: N.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add app/settings.tsx
git commit -m "feat: add settings screen with background checks, reminders, and defaults"
```

---

### Task 13: Update `app/(tabs)/_layout.tsx` — Add drawer navigation

**Files:**
- Modify: `app/(tabs)/_layout.tsx`

- [ ] **Step 1: Write the drawer-wrapped layout**

Replace the entire file with:

```tsx
import { Tabs, router } from 'expo-router';
import { useColorScheme, StyleSheet, Text, TouchableOpacity, View, Platform } from 'react-native';
import { Provider as PaperProvider } from 'react-native-paper';
import { lightTheme, darkTheme } from '../../constants/theme';
import { N } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

const DRAWER_WIDTH = 280;

type DrawerItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  route: string;
};

const DRAWER_ITEMS: DrawerItem[] = [
  { icon: 'home-outline', label: 'Home', route: '/(tabs)' },
  { icon: 'sparkles-outline', label: 'Resurface', route: '/resurface' },
  { icon: 'skull-outline', label: 'Dead Links', route: '/deadlinks' },
  null as any,
  { icon: 'settings-outline', label: 'Settings', route: '/settings' },
];

let openDrawerFn: (() => void) | null = null;

export function openDrawer() {
  openDrawerFn?.();
}

export default function Layout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const overlayRef = useRef<TouchableOpacity>(null);

  const open = useCallback(() => {
    setDrawerOpen(true);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(overlayAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, overlayAnim]);

  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -DRAWER_WIDTH,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(overlayAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => setDrawerOpen(false));
  }, [slideAnim, overlayAnim]);

  useEffect(() => {
    openDrawerFn = open;
    return () => { openDrawerFn = null; };
  }, [open]);

  return (
    <PaperProvider theme={theme}>
      <View style={styles.root}>
        <Tabs
          tabBar={() => null}
          screenOptions={{ headerShown: false }}
        >
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
        </Tabs>

        {/* Drawer overlay */}
        {drawerOpen && (
          <TouchableOpacity
            ref={overlayRef as any}
            style={[styles.overlay, { opacity: overlayAnim }]}
            activeOpacity={1}
            onPress={close}
          />
        )}

        {/* Drawer panel */}
        <Animated.View
          style={[
            styles.drawer,
            { paddingTop: insets.top, transform: [{ translateX: slideAnim }] },
          ]}
        >
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerTitle}>LinkVerse</Text>
          </View>

          {DRAWER_ITEMS.map((item, idx) => {
            if (!item) {
              return <View key="sep" style={styles.drawerSeparator} />;
            }
            return (
              <TouchableOpacity
                key={item.route}
                style={styles.drawerItem}
                onPress={() => {
                  close();
                  setTimeout(() => {
                    if (item.route === '/(tabs)') {
                      router.replace('/(tabs)');
                    } else {
                      router.push(item.route as any);
                    }
                  }, 200);
                }}
                activeOpacity={0.7}
              >
                <Ionicons name={item.icon} size={20} color={N.inkMuted} />
                <Text style={styles.drawerItemLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      </View>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    zIndex: 10,
  },
  drawer: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: N.surface,
    zIndex: 11,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  drawerHeader: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  drawerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: N.ink,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  drawerItemLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: N.ink,
  },
  drawerSeparator: {
    height: 1,
    backgroundColor: N.rule,
    marginVertical: 8,
    marginHorizontal: 20,
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add app/\(tabs\)/_layout.tsx
git commit -m "feat: add drawer navigation to tab layout with Resurface, Dead Links, Settings entries"
```

---

### Task 14: Update `app/(tabs)/index.tsx` — Remove pills, add hamburger, use shared checker

**Files:**
- Modify: `app/(tabs)/index.tsx`

- [ ] **Step 1: Add import for shared checker and drawer**

Add after existing imports:

```typescript
import { checkStaleLinks } from '../../utils/linkCheckerScheduler';
import { openDrawer } from './_layout';
```

Remove the import for `checkUrlStatus` (line 20) since `repingStaleLinks` will be removed:

```typescript
// Remove: import { checkUrlStatus } from '../../utils/urlResolver';
```

- [ ] **Step 2: Remove duplicated `repingStaleLinks` function**

Delete lines 27-65 (the entire `SEVEN_DAYS_MS`, `DEADLINE_OFFSET_MS`, and `repingStaleLinks` function).

- [ ] **Step 3: Replace header pills with hamburger icon**

In the JSX header section (around lines 264-286), replace the `headerActions` view:

From:
```tsx
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={() => router.push('/resurface' as any)} style={styles.resurfacePill}>
                ...
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/deadlinks')} style={styles.deadPill}>
                ...
              </TouchableOpacity>
            </View>
```

To:
```tsx
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={() => openDrawer()} style={styles.hamburgerBtn}>
                <Ionicons name="menu" size={22} color={N.ink} />
              </TouchableOpacity>
            </View>
```

Remove the `setTodaysCount` state and its usage in the header since the pills are gone. However keep `deadCount` since it's useful — we can optionally show a badge on the drawer hamburger later.

- [ ] **Step 4: Replace foreground stale check call**

Lines 215-233. The `useEffect` currently has its own stale check call. Replace with the shared one:

Change:
```typescript
      getLinks()
        .then(async loaded => {
          const deadCount = await repingStaleLinks(loaded);
          if (deadCount > 0) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: 'Links went dead',
                body: `${deadCount} link${deadCount > 1 ? 's' : ''} you saved ${deadCount > 1 ? 'are' : 'is'} no longer reachable.`,
                data: { type: 'deadLinks', count: deadCount },
              },
              trigger: null,
            });
          }
        })
        .then(() => fetchLinks())
        .catch(() => {});
```

To:
```typescript
      checkStaleLinks({ now: new Date(), deadlineMs: 25_000, notifyOnDead: true })
        .then(() => fetchLinks())
        .catch(() => {});
```

- [ ] **Step 5: Remove unused imports**

Remove `import * as Notifications from 'expo-notifications';` (line 17) since the notification is now sent by `checkStaleLinks` internally.

- [ ] **Step 6: Add hamburger button style**

Add to the StyleSheet:

```typescript
  hamburgerBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
```

- [ ] **Step 7: Remove deadCount computation if pills are gone**

Lines 249-250 have `const deadCount = ...` — keep this for now (it was used by pills but may be useful for future badge). Or remove if unused. It's referenced nowhere else after pills are removed, so remove it:

Remove line 250:
```typescript
  const deadCount = links.filter(l => l.status === 'dead' && !l.ignored).length;
```

- [ ] **Step 8: Verify no stale style references**

Remove the pill-related styles from the StyleSheet if they exist (`resurfacePill`, `resurfacePillText`, `resurfaceBadge`, `resurfaceBadgeText`, `deadPill`, `deadPillText`, `deadPillBadge`, `deadPillBadgeText`). Check the styles section at the bottom of the file.

- [ ] **Step 9: Commit**

```bash
git add app/\(tabs\)/index.tsx
git commit -m "feat: replace header pills with hamburger drawer, use shared checkStaleLinks"
```

---

### Task 15: Update `app/quicksave.tsx` — Pre-fill default reminder, schedule on save

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Add imports**

Add after existing imports:

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
```

- [ ] **Step 2: Pre-fill `settings_default_reminder` on mount**

In `QuickSaveCore`, add a `useEffect` after the state declarations (after around line 50):

```typescript
  useEffect(() => {
    (async () => {
      const defaultReminder = await AsyncStorage.getItem('settings_default_reminder');
      if (defaultReminder === 'none') {
        setResurfaceEnabled(false);
        setReminderChoice('tomorrow');
      } else if (defaultReminder === 'tomorrow' || defaultReminder === '1week' || defaultReminder === '1month') {
        setResurfaceEnabled(true);
        setReminderChoice(defaultReminder);
      }
    })();
  }, []);
```

- [ ] **Step 3: Schedule reminder after successful save**

In the `handleSave` function, after the save succeeds (around line 248, after `showSnack('Link saved!')`), add:

```typescript
      if (resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
```

Insert this right after `showSnack('Link saved!');` (line 248).

- [ ] **Step 4: Commit**

```bash
git add app/quicksave.tsx
git commit -m "feat: pre-fill default reminder setting and schedule per-link notification on save (quicksave)"
```

---

### Task 16: Update `app/addlink.tsx` — Pre-fill default reminder, schedule on save

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Add imports**

Add after existing imports:

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
```

- [ ] **Step 2: Pre-fill `settings_default_reminder` on mount**

Find the `resurfaceEnabled` and `reminderChoice` state declarations in `addlink.tsx` (similar pattern to quicksave). Add after them:

```typescript
  useEffect(() => {
    (async () => {
      const defaultReminder = await AsyncStorage.getItem('settings_default_reminder');
      if (defaultReminder === 'none') {
        setResurfaceEnabled(false);
        setReminderChoice('tomorrow');
      } else if (defaultReminder === 'tomorrow' || defaultReminder === '1week' || defaultReminder === '1month') {
        setResurfaceEnabled(true);
        setReminderChoice(defaultReminder);
      }
    })();
  }, []);
```

- [ ] **Step 3: Schedule reminder after successful save**

Find the save success path in `addlink.tsx` (the `handleSave` equivalent). After `showSnack('Link saved!')`, add:

```typescript
      if (resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
```

- [ ] **Step 4: Commit**

```bash
git add app/addlink.tsx
git commit -m "feat: pre-fill default reminder setting and schedule per-link notification on save (addlink)"
```

---

### Task 17: Update `app/links/[id].tsx` — Wire Done/Mute to notificationScheduler

**Files:**
- Modify: `app/links/[id].tsx`

- [ ] **Step 1: Add imports**

Add after existing imports:

```typescript
import { cancelLinkReminder, rescheduleOnIntervalAdvance } from '../../utils/notificationScheduler';
import { advanceInterval } from '../../utils/resurfaceEngine';
```

Note: `handleMarkRead` and `handleSkipResurface` are already imported from `resurfaceEngine`.

- [ ] **Step 2: Update `handleMarkAsRead` (line 177)**

Replace the function with:

```typescript
  const handleMarkAsRead = async () => {
    if (!link) return;
    try {
      const changes = handleMarkRead(link);
      await updateLink(link.id, changes);
      setLink(prev => prev ? { ...prev, ...changes } : prev);

      const current = link as LinkType;
      const { nextAt } = advanceInterval(current);
      if (nextAt && current.resurfaceEnabled && !current.skipResurface) {
        const updated = { ...current, ...changes, nextResurfaceAt: null };
        const notifId = await rescheduleOnIntervalAdvance(updated, nextAt);
        if (notifId) {
          await updateLink(current.id, { notificationId: notifId });
          setLink(prev => prev ? { ...prev, notificationId: notifId } : prev);
        }
      } else {
        await cancelLinkReminder(current);
        await updateLink(current.id, { notificationId: undefined });
        setLink(prev => prev ? { ...prev, notificationId: undefined } : prev);
      }
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };
```

- [ ] **Step 3: Update `handleSkipResurfaceAction` (line 188)**

Replace the function with:

```typescript
  const handleSkipResurfaceAction = async () => {
    if (!link) return;
    try {
      const changes = handleSkipResurface(link);
      await updateLink(link.id, changes);
      setLink(prev => prev ? { ...prev, ...changes } : prev);

      await cancelLinkReminder(link as LinkType);
      await updateLink(link.id, { notificationId: undefined } as any);
      setLink(prev => prev ? { ...prev, notificationId: undefined } : prev);
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };
```

- [ ] **Step 4: Commit**

```bash
git add app/links/\[id\].tsx
git commit -m "feat: wire done/mute actions to notificationScheduler for rescheduling and cancelling reminders"
```

---

### Task 18: Final verification — lint and typecheck

**Files:**
- All modified files

- [ ] **Step 1: Run lint**

```bash
npm run lint
```

Expected: No new errors. Fix any lint issues before proceeding.

- [ ] **Step 2: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: No type errors. Fix any type issues before proceeding.

- [ ] **Step 3: Review git diff**

```bash
git diff --stat HEAD
```

Expected: Summary of all files changed.

- [ ] **Step 4: Commit any fixup changes**

```bash
git add -A
git commit -m "fix: lint and typecheck fixes for background notifications feature"
```

---

## Summary of All Changes

| File | Action |
|------|--------|
| `utils/sanitizeText.ts` | New — HTML entity decoder |
| `utils/linkCheckerScheduler.ts` | New — unified stale link checker |
| `utils/notificationScheduler.ts` | New — per-link reminder scheduler |
| `components/SettingsRow.tsx` | New — toggle/picker row component |
| `app/settings.tsx` | New — settings screen |
| `utils/linkPreview.ts` | Modify — decode HTML entities at save time |
| `components/LinkCard.tsx` | Modify — decode HTML entities at display time |
| `interfaces/interfaces.d.ts` | Modify — add `notificationId` |
| `utils/db.ts` | Modify — V8 migration, rowToLink, saveLink, updateLink, getLinksWithPendingResurface |
| `utils/backgroundLinkChecker.ts` | Modify — use shared checker, remove repingStaleLinks, remove generic nudge, add settings |
| `utils/resurfaceEngine.ts` | No changes — pure functions, notification wiring in callers |
| `app/_layout.tsx` | Modify — notification handlers, settings route, post-update catch-up |
| `app/(tabs)/_layout.tsx` | Modify — drawer navigation |
| `app/(tabs)/index.tsx` | Modify — remove pills, add hamburger, use shared checker |
| `app/quicksave.tsx` | Modify — pre-fill default reminder, schedule on save |
| `app/addlink.tsx` | Modify — pre-fill default reminder, schedule on save |
| `app/links/[id].tsx` | Modify — wire Done/Mute to notificationScheduler |
