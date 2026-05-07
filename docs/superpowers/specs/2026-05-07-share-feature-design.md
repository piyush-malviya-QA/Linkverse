# Share Feature + SQLite Migration — Design Spec

**Date:** 2026-05-07  
**Platform:** Android only (iOS deferred)  
**Scope:** Two coupled changes — migrate persistence from `links.json` to SQLite, then build background share-to-save on top of it.

---

## 1. Overview

Users can share any link from any Android app (browser, YouTube, Reddit, etc.) directly to Linkverse. The app receives the intent, moves immediately to background, runs the full metadata pipeline silently, and fires a local push notification. The user never has to open Linkverse manually.

---

## 2. Architecture

### Entry Point

`react-native-share-menu` receives the Android share intent via the existing listener in `utils/shareHandler.ts`. The current navigation to `/(tabs)/addlink` is replaced with:

1. `BackHandler` call to move the app to background (~200ms, near-invisible)
2. `autoSave(sharedUrl)` call to run the pipeline

### Background Processing (Approach C)

No native code. The app launches via the Android intent, immediately calls `BackHandler.exitApp()` to push the task behind the current app in the stack (without killing the JS context), then processes in the background. On most devices this is imperceptible to the user.

### Pipeline (reuses all existing utils)

```
autoSave(sharedUrl)
  1. Duplicate check    → db.findByUrl(sharedUrl)
  2. resolveUrl()       → final URL + originalUrl
  3. Duplicate check 2  → db.findByUrl(resolvedUrl)  [catches shortened URLs]
  4. checkLinkStatus()  → block dead links
  5. fetchOEmbed()      → title, image, description, author
     └─ fallback: getLinkPreview()
  6. getPlatform()      → platform name + icon
  7. db.saveLink()      → write to SQLite
  8. Fire notification
```

---

## 3. SQLite Schema

**Table: `links`**

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PRIMARY KEY | existing generated id format |
| `shared_url` | TEXT NOT NULL | raw URL from share intent or user input |
| `url` | TEXT NOT NULL | resolved final URL |
| `title` | TEXT | |
| `description` | TEXT | |
| `image` | TEXT | thumbnail URL |
| `favicon` | TEXT | |
| `platform` | TEXT | e.g. "YouTube", "GitHub" |
| `platform_icon` | TEXT | icon identifier |
| `status` | TEXT | `'ok' \| 'dead' \| 'unknown'` |
| `created_at` | INTEGER | unix timestamp (ms) |

### Migration from links.json

On first launch after update, a one-time migration reads `links.json`, maps each record to the new schema, and inserts into SQLite. `links.json` is left in place as a backup — not deleted.

Migration is gated by an AsyncStorage flag `db_migrated_v1` to ensure it only runs once.

---

## 4. New Files

### `utils/db.ts`
SQLite service layer. Exposes:
- `initDb()` — create table if not exists, run migration if needed
- `getLinks()` → `Link[]` ordered by `created_at DESC`
- `getLinkById(id)` → `Link | null`
- `saveLink(link)` → `void`
- `updateLinkStatus(id, status)` → `void`
- `findByUrl(url)` → `Link | null` — checks both `shared_url` and `url` columns

### `utils/autoSave.ts`
Orchestrates the full pipeline for background share saving. Handles all three notification outcomes. No UI — pure logic.

---

## 5. Notifications

Uses `expo-notifications` (local only, no push server).

| Case | Title | Body | Tap action |
|---|---|---|---|
| Success | "✓ Link saved" | — | Open `/(tabs)/` |
| Duplicate | "Already saved" | — | Open `/links/[id]` |
| Failure | "Failed to save" | Reason (dead link / network error / invalid URL) | Open `/(tabs)/addlink?sharedUrl=...` |

Notification permission is requested on first app launch in `_layout.tsx`.

Notification tap handling is wired in `_layout.tsx` via `expo-notifications` response listener + `expo-router` navigation.

---

## 6. Modified Files

| File | Change |
|---|---|
| `utils/shareHandler.ts` | Replace navigation with `autoSave()` + `BackHandler.exitApp()` |
| `app/_layout.tsx` | Add `initDb()` call, notification permission request, notification tap handler |
| `app/(tabs)/index.tsx` | Read from `db.getLinks()` instead of `links.json` |
| `app/(tabs)/addlink.tsx` | Write via `db.saveLink()` instead of `links.json` |
| `app/links/[id].tsx` | Read via `db.getLinkById()` instead of `links.json` |

---

## 7. New Dependencies

| Package | Purpose |
|---|---|
| `expo-sqlite` | SQLite database |
| `expo-notifications` | Local push notifications |

---

## 8. Error Handling

| Error | Notification |
|---|---|
| Link is dead (404/410/5xx) | "Failed to save: link appears to be dead" |
| Network error / timeout | "Failed to save: network error" |
| Duplicate URL | "Already saved" (not an error, separate flow) |
| Invalid URL (no http/https) | "Failed to save: invalid URL" |
| Pipeline throws unexpectedly | "Failed to save: something went wrong" |

All errors are caught in `autoSave.ts` — nothing should crash the background task silently.

---

## 9. Out of Scope

- iOS Share Extension (deferred)
- Cloud sync / remote database
- Editing or tagging during share (no UI during share flow)
- Retry mechanism for failed saves (user can re-share or open Add Link manually)
