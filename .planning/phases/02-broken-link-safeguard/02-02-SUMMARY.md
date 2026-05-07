# Phase 2 Plan 2: Dead-Link Badge + Background Re-Ping — Summary

**Dead links are now visually flagged on LinkCard and stale links are silently re-verified in the background each time the home screen is focused.**

## Accomplishments

- Added "Dead link" chip to `LinkCard` using `theme.colors.errorContainer` / `onErrorContainer` — renders only when `link.status === 'dead'`, hidden for ok/unknown
- Added `repingStaleLinks()` to `index.tsx` — fires after `fetchLinks()` on home screen focus, checks links older than 7 days or with non-ok status in parallel, rewrites `links.json` only when at least one status changed
- Fixed pre-existing navigation race in `app/index.tsx` — replaced `useEffect(() => router.replace(...))` with declarative `<Redirect>` to eliminate "navigated before Root Layout mounted" error

## Files Created/Modified

- `components/LinkCard.tsx` — dead-link badge chip added below domain chip in `contentContainer`
- `app/(tabs)/index.tsx` — `repingStaleLinks()` function + fire-and-forget call on home focus
- `app/index.tsx` — replaced router.replace useEffect with `<Redirect href="/(tabs)" />`

## Decisions Made

- Re-ping reads `links.json` independently of React state to avoid stale-closure issues with the `links` state variable
- Updated statuses surface via the existing 2 s polling interval (`checkForUpdates`) rather than calling `setLinks` directly — avoids a mid-render flash

## Issues Encountered

- Pre-existing navigation error ("navigated before Root Layout mounted") surfaced during testing — fixed by switching to `<Redirect>` (auto-fix per deviation rules)

## Next Step

Phase 2 complete — ready for Phase 3: oEmbed Layer (`/gsd:plan-phase 3`)
