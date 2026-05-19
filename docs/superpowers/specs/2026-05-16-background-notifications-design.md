# Background Notifications, Reminders & Dead Link Checks — Design Spec

**Date:** 2026-05-16
**Status:** Approved

---

## Problem Statement

The app has one background task (`LINKVERSE_STALE_LINK_CHECK`, once-per-day) that checks for dead links and sends a generic "You have N links waiting" resurface nudge. Reminders are SRS-based — links get a `nextResurfaceAt` but no actual notification fires at that time. The dead link notification tap handler is broken (no `deadLinks` case in the response listener). There is no settings page for users to control any of this.

## Goals

1. **Guaranteed per-link reminder delivery** — schedule exact-date local notifications at save time so reminders fire even if the app is killed
2. **Fix dead link notification UX** — make tapping a dead link notification navigate somewhere useful
3. **Consolidate dead link logic** — remove duplication between foreground and background `repingStaleLinks`
4. **Add user settings** — let users toggle background checks, reminders, dead link notifications, and set defaults
5. **Reorganize navigation** — move Resurface, Dead Links, and Settings into a hamburger drawer

## Non-Goals

- Changing the staleness threshold (remains 7 days)
- Changing the background task interval (remains 1440 min / 1 day)
- Foreground service (deferred to v2 — would require a custom Expo module)
- iOS silent push notifications
- Changing the `expo-background-task` / `expo-task-manager` stack

---

## Architecture

```
SAVE FLOW                          BACKGROUND CYCLE (once/day)
─────────                          ──────────────────────────
User saves link with               WorkManager (expo-background-task)
"Remind me: Tomorrow"              wakes app
        │                                  │
        ▼                                  ▼
prepareResurfaceOnSave()          checkStaleLinks()
→ nextResurfaceAt = +1 day        (unified logic, checks links >7d stale)
        │                                  │
        ▼                                  ▼
scheduleLinkReminder()            dead links found?
→ notification for exact date             │
→ stores notificationId           send deadLink notification
                                          │
        USER TAPS NOTIFICATION            ▼
        ─────────────────────     handler → /deadlinks
        → /links/[linkId]

USER TAPS REMINDER NOTIFICATION
──────────────────────────────
    → /links/[linkId]

MARKED AS DONE / MUTED
─────────────────────
cancelLinkReminder(link)
advance interval → schedule next
```

### Navigation Architecture

```
Root Stack (app/_layout.tsx)
├── / → redirects to (tabs)
├── (tabs) — Drawer wrapper
│   ├── Home (index)
│   ├── Resurface (/resurface)          ← drawer item
│   ├── Dead Links (/deadlinks)         ← drawer item
│   └── Settings (/settings)            ← drawer item
├── /links/[id]
├── /quicksave
├── /addlink
```

---

## Component Breakdown

### 1. `utils/notificationScheduler.ts` — New

Schedules and cancels per-link reminder notifications.

```
scheduleLinkReminder(link: Link): Promise<string | null>
  - Schedules a local notification via Notifications.scheduleNotificationAsync
  - Trigger: date trigger at link.nextResurfaceAt
  - Content: "Time to read: {link.title}"
  - Data: { type: 'reminder', linkId: link.id }
  - Returns notificationId (stored on the link row)
  - On failure (e.g. iOS 64 cap): log, return null — catch-up handles it next cycle

cancelLinkReminder(link: Link): Promise<void>
  - Cancels by link.notificationId via Notifications.cancelScheduledNotificationAsync
  - Null-safe — no-op if notificationId is missing

cancelAllReminders(): Promise<void>
  - Calls Notifications.cancelAllScheduledNotificationsAsync

rescheduleOnIntervalAdvance(link: Link, newNextAt: Date): Promise<void>
  - Cancel old + schedule new for the advanced interval

scheduleCatchupForExistingLinks(links: Link[]): Promise<void>
  - One-time: schedules notifications for all links with resurfaceEnabled=true
    and nextResurfaceAt in the future, and no notificationId yet
  - Caps at 60 pending to stay under iOS limit
```

### 2. `utils/linkCheckerScheduler.ts` — New

Unified stale link checker — extracted from the duplicated `repingStaleLinks` in `app/(tabs)/index.tsx` and `utils/backgroundLinkChecker.ts`.

```
checkStaleLinks(options: {
  now: Date,
  deadlineMs: number,    // max execution time (e.g. 25000ms)
  notifyOnDead: boolean, // whether to fire a notification for newly-dead links
  db: SQLiteDatabase,
}): Promise<{ deadCount: number; totalChecked: number }>

  - Fetches all links where !ignored AND lastCheckedAt > 7 days old
  - Processes in batches of 5 with exponential backoff (1s → 2s → 4s)
  - Stops if Date.now() exceeds deadline
  - Calls checkLinkStatus(link.url) per link, updates lastCheckedAt and status
  - If notifyOnDead and deadCount > 0, schedules a deadLink notification
```

### 3. `utils/backgroundLinkChecker.ts` — Modified

- Remove duplicated `repingStaleLinks` logic — call `checkStaleLinks()` from linkCheckerScheduler
- **Remove** the generic resurface notification ("Hey, check out your saved links")
- Read settings from AsyncStorage before executing:
  - If `settings_bg_checks_enabled` === false → return Success immediately
  - If `settings_deadlink_notifications_enabled` === false → pass `notifyOnDead: false`

### 4. `utils/resurfaceEngine.ts` — Modified

- In `advanceInterval()` (called when user marks a link as Done): after computing new `nextResurfaceAt`, call `rescheduleOnIntervalAdvance(link, newNextAt)` from notificationScheduler
- In `handleSkipResurface()` (called on Mute): call `cancelLinkReminder(link)`

### 5. `utils/db.ts` — Modified

**Migration V8:**
```
ALTER TABLE links ADD COLUMN notification_id TEXT;
```

**AsyncStorage key:** `db_migrated_v8`

**`rowToLink()` updated:** maps `notification_id` → `notificationId`

**New DB functions:**
```
getLinksWithPendingResurface(now: string): Promise<Link[]>
  - Returns links where resurfaceEnabled=1, nextResurfaceAt > now, notificationId IS NULL
  - Used by the one-time catch-up
```

### 6. `app/_layout.tsx` — Modified

**Notification response listener additions:**
```typescript
// Add deadLinks case
case 'deadLinks':
  router.navigate('/deadlinks');
  break;
// Add reminder case
case 'reminder':
  if (data.linkId) router.navigate(`/links/${data.linkId}`);
  else router.navigate('/resurface');
  break;
```

**One-time catch-up call (post-migration):**
After DB init + migrations, call `scheduleCatchupForExistingLinks()` if V8 migration just ran.

**Route registration:**
```tsx
<Stack.Screen name="settings" options={{ headerShown: false }} />
```
Added to the Stack navigator.

### 7. `app/(tabs)/_layout.tsx` — Modified

Wrap content in a drawer/panel. The drawer contains:
- Resurface → `/resurface`
- Dead Links → `/deadlinks`
- Settings → `/settings`

Implementation: Use a custom drawer component (backed by `react-native-gesture-handler` DrawerLayout or a simple animated overlay panel) since Expo Router doesn't ship a drawer layout. The drawer opens via the hamburger ☰ icon in the home screen header.

### 8. `app/(tabs)/index.tsx` — Modified

- **Remove** the Resurface and Dead Links header pills (the pill buttons that currently sit in the top bar)
- **Replace** with a hamburger icon `☰` that opens the drawer
- Search icon and add icon remain
- **Remove** duplicated `repingStaleLinks` — import and call `checkStaleLinks` from `linkCheckerScheduler` instead
- The stale check on app focus remains, but uses the unified function

### 9. `app/settings.tsx` — New

Settings screen with grouped sections:

**Background & Checks**
- Toggle: "Background link checks" — AsyncStorage key `settings_bg_checks_enabled`, default `true`
- Toggle: "Resurface reminders" — AsyncStorage key `settings_resurface_reminders_enabled`, default `true`
- Toggle: "Dead link notifications" — AsyncStorage key `settings_deadlink_notifications_enabled`, default `true`

**Save Defaults**
- Picker: "Default reminder" — options: `Tomorrow`, `1 week`, `1 month`, `None` — AsyncStorage key `settings_default_reminder`
- Toggle: "Ignore private URLs by default" — AsyncStorage key `settings_default_ignore_private`

### 10. `components/SettingsRow.tsx` — New

Reusable row component:
```
SettingsRow({ label, description, value, onToggle, type: 'toggle' | 'picker' })
```
Renders a label + description + toggle switch or picker control.

### 11. `interfaces/interfaces.d.ts` — Modified

Add to `Link` interface:
```typescript
notificationId?: string;
```

### 12. `app/quicksave.tsx` & `app/addlink.tsx` — Modified

On mount / when the reminder section renders:
- Read `settings_default_reminder` from AsyncStorage
- Pre-fill `resurfaceEnabled` and `reminderChoice` accordingly:
  - `'none'` → "Just keep it" checked, `resurfaceEnabled: false`
  - `'tomorrow'` / `'1week'` / `'1month'` → corresponding radio selected, `resurfaceEnabled: true`

After saving a link with `resurfaceEnabled: true`:
- Call `scheduleLinkReminder(link)` with the saved link object (including the newly computed `nextResurfaceAt`)
- Store the returned `notificationId` by updating the link row via `updateLink({ ...link, notificationId })`

### 13. `app/links/[id].tsx` — Modified

- **Done action (`handleMarkAsRead`):** After advancing interval and computing new `nextResurfaceAt`, call `rescheduleOnIntervalAdvance(link, newNextAt)` + update the link row with the new `notificationId`
- **Mute action (`handleSkipResurfaceAction`):** Call `cancelLinkReminder(link)` + update link row with `notificationId: null`

### 14. `utils/sanitizeText.ts` — New

Decodes HTML entities from titles and descriptions before they reach the UI. The regex fast path in `fetchLinkMetadata` (`utils/linkPreview.ts`) captures raw entity strings like `&#039;` and `&amp;` without decoding them.

**`decodeHtmlEntities(text: string): string`**
- Maps: `&amp;` → `&`, `&lt;` → `<`, `&gt;` → `>`, `&quot;` → `"`, `&#039;` → `'`, `&#x27;` → `'`, `&apos;` → `'`
- Regex-based decoder — no external dependency needed
- Idempotent: safe to call on already-clean text

**Applied in two places:**
1. **At save time** — `utils/linkPreview.ts:extractWithRegex()` calls `decodeHtmlEntities()` on the extracted `title` and `description` before returning them. Ensures all data entering the DB is clean.
2. **At display time** — `components/LinkCard.tsx` and preview cards in `quicksave.tsx`/`addlink.tsx` call `decodeHtmlEntities()` as a safety net for any existing data that may still have raw entities.

---

## Data Flow

### Saving a link with reminder

```
quicksave.tsx / addlink.tsx
  → prepareResurfaceOnSave(reminderChoice)  // computes nextResurfaceAt, resurfaceEnabled, etc.
  → db.insertLink(link)                      // saves to DB
  → notificationScheduler.scheduleLinkReminder(link)
    → Notifications.scheduleNotificationAsync({
        content: { title: "Time to read: {link.title}", data: { type: 'reminder', linkId } },
        trigger: { type: 'date', date: nextResurfaceAt }
      })
    → returns notificationId
  → db.updateLink({ ...link, notificationId })
```

### Background task execution

```
WorkManager wakes app
  → backgroundTask(BackgroundTask.TaskData)
    → read settings from AsyncStorage
    → if bg_checks disabled: return Success
    → checkStaleLinks({ notifyOnDead: settings.deadlink_notifications_enabled })
      → for each stale link: checkLinkStatus(url) → update lastCheckedAt, status
      → if new dead links found and notifyOnDead:
        → Notifications.scheduleNotificationAsync({
            content: { title: "Links went dead", data: { type: 'deadLinks', count } },
            trigger: null  // immediate
          })
    → return Success
```

### User taps notification

```
expo-notifications response listener (app/_layout.tsx)
  → data.type === 'reminder'    → router.navigate(`/links/${linkId}`)
  → data.type === 'deadLinks'   → router.navigate('/deadlinks')
```

### User marks link as Done

```
links/[id].tsx
  → handleMarkAsRead()
    → advanceInterval(link)  // computes new nextResurfaceAt
    → db.updateLink({ readAt, nextResurfaceAt, resurfaceIntervalIdx, notificationId })
    → notificationScheduler.rescheduleOnIntervalAdvance(link, newNextAt)
```

### User toggles settings OFF

```
settings.tsx
  → setAsyncStorage('settings_resurface_reminders_enabled', 'false')
  → notificationScheduler.cancelAllReminders()
  → db.bulkUpdate(links.map(l => ({ ...l, notificationId: null })))
```

### Post-update catch-up (one-time)

```
app/_layout.tsx (after DB init, when V8 migration just ran)
  → db.getLinksWithPendingResurface(new Date().toISOString())
  → notificationScheduler.scheduleCatchupForExistingLinks(links)
  → db.bulkSetNotificationIds(results)
```

---

## AsyncStorage Keys

| Key | Type | Default | Purpose |
|-----|------|---------|---------|
| `db_migrated_v8` | `'true'` | — | V8 migration flag |
| `settings_bg_checks_enabled` | `'true'` / `'false'` | `'true'` | Enable/disable background task |
| `settings_resurface_reminders_enabled` | `'true'` / `'false'` | `'true'` | Enable/disable per-link reminder notifications |
| `settings_deadlink_notifications_enabled` | `'true'` / `'false'` | `'true'` | Enable/disable dead link found notifications |
| `settings_default_reminder` | `'tomorrow'` / `'1week'` / `'1month'` / `'none'` | `'tomorrow'` | Pre-filled reminder choice on save screens |
| `settings_default_ignore_private` | `'true'` / `'false'` | `'false'` | Auto-ignore private IP URLs |

---

## Edge Cases & Error Handling

### Notification scheduling fails
- Silent catch in `scheduleLinkReminder` — returns `null` for `notificationId`
- The background task still catches eligible links (resurface cycle continues even without notif)
- Post-update catch-up skips links that already have a `notificationId`

### iOS 64-pending limit
- `scheduleCatchupForExistingLinks` caps at 60 pending
- `scheduleLinkReminder` silently fails if the cap is hit — logs warning
- User action (Done/Mute) frees up slots by cancelling old notifications

### Device reboot
- WorkManager automatically reschedules periodic tasks (no BOOT_COMPLETED handler needed)
- Scheduled local notifications survive reboot on both iOS (UNUserNotificationCenter) and Android (AlarmManager)

### Multiple links share the same `nextResurfaceAt` time
- Each gets its own notification with its own `linkId` in data — handled independently

### User rapidly toggles settings
- Each toggle is idempotent — cancelAllReminders doesn't break if called twice

### Stale link check overlaps with itself
- The `last_check_batch` AsyncStorage key is checked before starting — if a batch is still running, skip this cycle

### Dead link notification without data
- Metadata field can be long — truncate title to one line in notification body

### HTML entities in titles/descriptions
- `decodeHtmlEntities()` handles `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#039;`, `&#x27;`, `&apos;`
- Called at save time (`extractWithRegex`) and display time (`LinkCard`, previews) for defense-in-depth
- Already-decoded text passes through unchanged (idempotent)

---

## Migration Plan

### V8 Schema Migration
1. Add `db_migrated_v8` check in the startup migration chain (after V7)
2. Run `ALTER TABLE links ADD COLUMN notification_id TEXT;`
3. Set `db_migrated_v8 = 'true'` in AsyncStorage
4. Run one-time `scheduleCatchupForExistingLinks()` for all links with pending resurface

### User-Facing Changes
- Existing users lose the Resurface/Dead Links pills from home screen — they now use the drawer (first-launch highlight or subtle onboarding?)
  - Decision: No onboarding. Drawer icon is standard and discoverable.
- Existing links with `resurfaceEnabled: true` get notifications scheduled automatically via catch-up
- Generic resurface nudge stops — users now get per-link notifications instead

---

## Testing Strategy

- **Unit:** `checkStaleLinks` with mocked DB and `checkLinkStatus`
- **Unit:** `scheduleLinkReminder` with mocked `expo-notifications`
- **Unit:** `decodeHtmlEntities` — verify `&#039;` → `'`, `&amp;` → `&`, idempotent on clean text
- **Integration:** Save a link with reminder → verify notification is scheduled → mark as Done → verify old cancelled, new scheduled
- **Integration:** Toggle settings OFF → verify all notifications cancelled
- **Manual:** Save a link with `&#039;` in title → verify clean title in card and preview
- **Manual:** Verify drawer navigation works on both iOS and Android
- **Manual:** Kill app, wait for `nextResurfaceAt`, verify notification fires
- **Manual:** Background task finds dead links → verify notification fires and tapping it opens /deadlinks
