# LinkVerse Revamp — Phase 2 Screen Revamps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Revamp all 8 screens to consume the Phase 1 shared components, following the prototype design.

**Architecture:** Each screen is rewritten to use the new component library while preserving all existing business logic, data fetching, and navigation. Styling switches from `StyleSheet.create` to inline styles with tokens from `constants/theme.ts`.

**Tech Stack:** React Native (Expo SDK 55), NativeWind, TypeScript, expo-router, expo-sqlite.

---

## Screen Inventory

| # | Screen | File | New Components Used | Complexity |
|---|--------|------|---------------------|------------|
| 1 | **Library Tab** | `app/(tabs)/index.tsx` | `LargeTitle`, `SegmentControl`, `SearchPill`, `LinkRow`, `EmptyState`, `FAB` | High |
| 2 | **Collections Tab** | `app/(tabs)/collections.tsx` | `LargeTitle`, `StatsBar`, `CollectionCard`, `LinkRow`, `FAB` | Medium |
| 3 | **Search Tab** | `app/(tabs)/search.tsx` | `SearchPill`, `LinkRow`, `EmptyState` | Medium |
| 4 | **Profile Tab** | `app/(tabs)/profile.tsx` | `LargeTitle`, `ProfileCard`, `SettingsCard`, `SettingsRow`, `iOSToggle` | Medium |
| 5 | **Add Link** | `app/addlink.tsx` | `NavBar`, `OptionCard`, `RadioOption`, `FieldLabel`, `PlainInput` | High |
| 6 | **Link Detail** | `app/links/[id].tsx` | `NavBar`, `ActionGrid`, `PropertyRow`, `Badge` | High |
| 7 | **Dead Links** | `app/deadlinks.tsx` | `NavBar`, `AlertBanner`, `LinkRow` | Medium |
| 8 | **Resurface** | `app/resurface.tsx` | `NavBar`, `LinkRow`, `EmptyState` | Low |

---

## Task 1: Library Tab (`app/(tabs)/index.tsx`)

**Requirements:**
- Remove `react-native-drawer-layout` Drawer entirely (navigation now via bottom tabs)
- Remove hamburger menu, compact header, old tab bar
- Add `LargeTitle` ("Library" + link count subtitle)
- Add `SearchPill` (tapping navigates to `/(tabs)/search`)
- Add `SegmentControl` for All / Pinned / Archive
- Replace `LinkCard` with `LinkRow`
- Keep day-grouped list headers (Today · N, Yesterday · N)
- Add `FAB` bottom-right → `/addlink`
- Remove resurface horizontal scroll entirely
- Preserve: data fetching (`getLinks`), pin toggle, `checkStaleLinks`, AppState refresh

**Files:**
- Modify: `app/(tabs)/index.tsx` (full rewrite of JSX, keep logic hooks)

---

## Task 2: Collections Tab (`app/(tabs)/collections.tsx`)

**Requirements:**
- Add `LargeTitle` ("Collections")
- Add `StatsBar` with: Total / Pinned / Lists / Dead counts (fetch from DB)
- "My Collections" section header
- 2-column `CollectionCard` grid (fetch collections from DB, 6 collections + "New collection" dashed card)
- "Smart Filters" section header
- `LinkRow`-style rows for Dead Links and Resurface (navigate to standalone screens)
- Add `FAB` bottom-right → `/addlink`

**Files:**
- Modify: `app/(tabs)/collections.tsx` (full rewrite)

---

## Task 3: Search Tab (`app/(tabs)/search.tsx`)

**Requirements:**
- `SearchPill` as active search input (auto-focused)
- Search across links (use existing search logic from old `app/search.tsx` if it exists, or build new)
- Horizontal filter chips as wrapping row (no horizontal scroll)
- Result count bar
- Results using `LinkRow` with text highlighting
- Empty state when no query ("Start typing to search your links")

**Files:**
- Modify: `app/(tabs)/search.tsx` (full rewrite)

---

## Task 4: Profile Tab (`app/(tabs)/profile.tsx`)

**Requirements:**
- `LargeTitle` ("Settings")
- `ProfileCard` with static placeholder (name: "Piyush", email, Pro badge)
- Grouped `SettingsCard` sections:
  - **Preferences**: Appearance picker, Default collection, Default sort
  - **Monitoring**: Health checks toggle, Dead link alerts toggle, Resurface reminders toggle
  - **Data**: Export, Import
- Sign out button
- App version footer

**Files:**
- Modify: `app/(tabs)/profile.tsx` (full rewrite)

---

## Task 5: Add Link (`app/addlink.tsx`)

**Requirements:**
- `NavBar` with title "Add Link"
- URL input → auto-fetched preview card (replaces input, with X to clear)
- `OptionCard` for: Ignore / Remind me / Just keep it
- Expanded `RadioOption` sub-options when "Remind me" checked (Tomorrow / 1 week / 1 month)
- `FieldLabel` + `PlainInput` for Tags and Collection
- 3-button footer: Cancel / Paste / Save
- **Preserve all existing logic**: URL validation, analysis, duplicate checking, saving, resurface scheduling, clipboard paste, sharedUrl handling

**Files:**
- Modify: `app/addlink.tsx` (rewrite JSX, preserve all hooks/handlers)

---

## Task 6: Link Detail (`app/links/[id].tsx`)

**Requirements:**
- Remove sticky header with back
- `NavBar` with floating back button over cover
- Hero `DetailCover` (gradient #EEF0FB → #F5E0E9) with floating emoji icon
- Title + URL pill
- Prominent "Open in browser" CTA
- `ActionGrid` (4 cols): Pin, Share, Archive, Delete
- Description section
- `PropertyRow` grouped section: Status, Tags, Collection, Saved, Last check
- Remove retry analysis button (or hide in overflow)
- **Preserve all existing logic**: data fetching, pin/share/archive/delete, resurface actions

**Files:**
- Modify: `app/links/[id].tsx` (rewrite JSX, preserve logic)

---

## Task 7: Dead Links (`app/deadlinks.tsx`)

**Requirements:**
- `NavBar` with back + title + overflow
- `AlertBanner` at top
- `LinkRow` with dead URL subtitle in red
- Inline per-row actions: Fix URL, Archive, Delete (below each row)
- Bulk actions section at bottom
- Remove checkbox batch selection
- **Preserve existing logic**: fetch dead links, delete, archive

**Files:**
- Modify: `app/deadlinks.tsx` (rewrite JSX, preserve logic)

---

## Task 8: Resurface (`app/resurface.tsx`)

**Requirements:**
- Keep as standalone screen (no horizontal scroll)
- Use `LinkRow` instead of `LinkCard`
- Group by milestone sections (Today's Picks, On This Day)
- `NavBar` + back
- **Preserve existing logic**: fetch links, `getTodaysPicks`, `getOnThisDay`

**Files:**
- Modify: `app/resurface.tsx` (rewrite JSX, preserve logic)

---

## Testing Strategy

1. **TypeScript:** Run `npx tsc --noEmit` after every screen.
2. **No unit tests** — visual/screens are integration-tested by rendering.
3. **Verify no regressions:** Each screen must still fetch data, navigate, and perform actions correctly.

---

## Execution Order

**Batch A (parallel):** Tasks 1–4 (all tab screens — independent)
**Batch B (parallel):** Tasks 5–8 (all stack screens — independent)

This maximizes parallel subagent execution.
