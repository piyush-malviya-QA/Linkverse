# Changelog

## 2026-07-01 — Removed orphaned search screen

**File removed:** `app/search.tsx`

**Why:** The screen at `app/search.tsx` was orphaned. The active search experience lives at `app/(tabs)/search.tsx`, which is registered in `app/(tabs)/_layout.tsx` as a tab screen. The orphaned file at `app/search.tsx` had no inbound references — no `router.push` calls, no imports, and no tab/route registration pointed to it. Removing it eliminates a dead route and a duplicate source of truth for the search UI.

**Verification:**
- `grep` for `from.*search`, `/search`, and `SearchScreen` produced no consumers of the deleted file.
- The active search screen (`app/(tabs)/search.tsx`) and its tab registration in `app/(tabs)/_layout.tsx:22` are untouched and remain the single source of truth.
