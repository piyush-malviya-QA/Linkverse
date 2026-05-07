# Roadmap: Linkverse — Link Preview Pipeline

## Overview

Five sequential phases that build a complete URL ingestion pipeline: from redirect resolution
through broken-link detection, rich metadata via oEmbed and link-preview-js, to platform
identification. Each phase adds a self-contained capability that the next phase depends on.

## Domain Expertise

None (established React Native + REST patterns throughout)

## Phases

- [x] **Phase 1: Redirect Resolution** — Follow redirects, resolve to final URL, store both original and resolved
- [ ] **Phase 2: Broken Link Safeguard** — HTTP status check, block dead links, badge + background re-ping
- [ ] **Phase 3: oEmbed Layer** — Official metadata endpoints for 15 major platforms
- [ ] **Phase 4: link-preview-js + Favicon** — OG/meta fallback for non-oEmbed sites + DuckDuckGo favicon
- [ ] **Phase 5: Platform Identification** — Domain → platform name map, platform chip on LinkCard

## Phase Details

### Phase 1: Redirect Resolution
**Goal**: On URL paste, fire a HEAD request (falling back to GET), follow all hops, capture the final URL. Store `originalUrl` + `url` on the Link record. Guard against loops with a 10-hop limit and 5 s timeout.
**Depends on**: Nothing (first phase)
**Research**: Unlikely (fetch + redirect follow)
**Plans**: 2 plans

Plans:
- [x] 01-01: Build `resolveUrl` service — HEAD→GET fallback, hop limit, timeout, shortener fast-path
- [x] 01-02: Wire `resolveUrl` into the add-link flow, update `Link` interface with `originalUrl`

---

### Phase 2: Broken Link Safeguard
**Goal**: After redirect resolution, gate saving on HTTP status. Block 404/410/5xx; warn on 401/403/429. Add `status` field to `Link`. Show dead-link badge on `LinkCard`. Background re-ping on home load for links older than 7 days.
**Depends on**: Phase 1
**Research**: Unlikely (status codes + UI badge)
**Plans**: 2 plans

Plans:
- [x] 02-01: Status-check logic + `Link.status` field (`'ok' | 'dead' | 'unknown'`) + block/warn UX
- [x] 02-02: Dead-link badge on `LinkCard` + background re-ping on home screen load

---

### Phase 3: oEmbed Layer
**Goal**: Before scraping, check resolved URL against a 15-provider registry and call the official oEmbed endpoint. Extract title, thumbnail, author, provider. Cache responses in memory for the session.
**Depends on**: Phase 2
**Research**: Unlikely (documented public endpoints)
**Plans**: 2 plans

Plans:
- [x] 03-01: Build provider registry (15 platforms) + `fetchOEmbed` service with session cache
- [x] 03-02: Wire oEmbed into preview pipeline (try oEmbed first, fall through if no match)

---

### Phase 4: link-preview-js + DuckDuckGo Favicon
**Goal**: For non-oEmbed URLs, replace the manual regex scraper with `link-preview-js`. Use DuckDuckGo favicon service as reliable fallback icon. Graceful degradation: domain + favicon only if library also fails.
**Depends on**: Phase 3
**Research**: Unlikely (MIT library, RN compatible)
**Plans**: 1 plan

Plans:
- [x] 04-01: Install `link-preview-js`, replace scraper in `addlink.tsx`, wire DuckDuckGo favicon, add final fallback

---

### Phase 5: Platform Identification
**Goal**: Map resolved domain to a known platform name (25 platforms covered) and icon. Add `platform` field to `Link`. Replace plain domain chip on `LinkCard` with platform chip.
**Depends on**: Phase 4
**Research**: Unlikely (static lookup table)
**Plans**: 1 plan

Plans:
- [x] 05-01: Build `getPlatform` utility (25-entry map + unknown fallback), update `Link` interface, update `LinkCard` UI

---

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Redirect Resolution | 2/2 | Complete | 2026-05-07 |
| 2. Broken Link Safeguard | 2/2 | Complete | 2026-05-07 |
| 3. oEmbed Layer | 2/2 | Complete | 2026-05-07 |
| 4. link-preview-js + Favicon | 1/1 | Complete | 2026-05-07 |
| 5. Platform Identification | 1/1 | Complete | 2026-05-07 |
