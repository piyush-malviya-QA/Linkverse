# Phase 1 Plan 1: resolveUrl Service — Summary

**Created `utils/urlResolver.ts` with a HEAD→GET fallback redirect resolver and shortener detection.**

## Accomplishments

- `resolveUrl(url)` exported and typed — returns `{ resolvedUrl, originalUrl, isShortened }`
- HEAD request attempted first; falls back to GET on 405/501; network errors propagate to caller
- 5s timeout via `AbortController` + `setTimeout` (no `AbortSignal.timeout` — not available in Hermes)
- Shortener fast-path detects 9 known domains (bit.ly, t.co, tinyurl.com, ow.ly, rebrand.ly, short.io, buff.ly, goo.gl, cutt.ly)
- TypeScript clean — no errors in this file

## Files Created/Modified

- `utils/urlResolver.ts` — new file, exports `resolveUrl`

## Decisions Made

- Used `response.url` (native fetch property) to get the post-redirect URL — no manual hop counting needed
- Fresh `AbortController` created for each fetch attempt to avoid reuse-after-abort

## Issues Encountered

None

## Next Step

Ready for 01-02-PLAN.md — wire resolveUrl into the add-link flow
