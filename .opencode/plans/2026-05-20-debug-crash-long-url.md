# Fix: App Crash on Long URL + URL Cleaning + Thumbnail Fallback

**Date:** 2026-05-20
**Issue:** App crashes when saving URLs with many tracking parameters (e.g., Emergent landing page with 10+ UTM params)
**Symptom:** App closes/crashes without processing the link (both quicksave and in-app save)

## Changes Required

### 1. New Utility: `utils/urlCleaner.ts` — Strip Tracking Parameters

Create a new function `cleanUrl(url: string): string` that:
- Parses the URL using `new URL()`
- Removes ALL tracking/query parameters from this blocklist:
  - **UTM params:** `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_adgroup`
  - **Google ads:** `gclid`, `gbraid`, `wbraid`, `gad_source`, `gad_campaignid`
  - **Facebook/Meta:** `fbclid`, `fb_action_ids`, `fb_action_types`, `fb_source`, `fb_ref`
  - **Twitter/X:** `twclid`, `twitter_ref`
  - **LinkedIn:** `li_fat_id`, `src`
  - **TikTok:** `ttclid`
  - **Pinterest:** `pin_id`
  - **Other common:** `matchtype`, `device`, `network`, `placement`, `creative`, `keyword`, `ref`, `referrer`, `igsh`, `share_id`, `si`
- Keeps meaningful params (e.g., `?v=abc123` for YouTube, `?p=123` for pagination, `?id=...` for page identity)
- Returns the cleaned URL string
- If URL parsing fails, returns the original URL (graceful fallback)

**Behavior:** The cleaned URL becomes THE URL stored in the database. We do NOT store the original URL with tracking params. The `url` field in the Link interface will contain the cleaned version.

### 2. New Utility: `utils/imageValidator.ts` — Thumbnail CDN Expiry Detection

Create a function `getValidThumbnail(imageUrl: string | null | undefined, domain: string): string | undefined` that:
- If `imageUrl` is null/undefined → return `undefined`
- Checks if the image URL contains CDN expiry indicators:
  - Query params like: `Expires=`, `Signature=`, `Key-Pair-Id=`, `token=`, `hash=`, `exp=`, `e=`, `deadline=`, `st=`
  - URL patterns from known CDN providers with signed URLs: `cloudfront.net`, `imgix.net`, `fastly.net`, `cloudinary.com` (when they have transform/expiry params)
  - Any URL where the query string contains a Unix timestamp that is in the past
- If expired CDN params detected → return `undefined` (trigger favicon fallback)
- If URL looks clean → return the `imageUrl` as-is
- **Fallback logic:** When this returns `undefined`, the calling code should use `https://icons.duckduckgo.com/ip3/${domain}.ico` as the thumbnail

### 3. Update: `app/quicksave.tsx` — Integrate Cleaning + Validation + Logging

In the `analyze()` function (around line 81-178):
- **After URL validation** (line 96), add: `const cleanedUrl = cleanUrl(formatted);` with `console.log('[quicksave] cleanedUrl:', cleanedUrl);`
- **Use `cleanedUrl`** for ALL downstream operations instead of `formatted`:
  - `resolveUrl(cleanedUrl)` instead of `resolveUrl(formatted)`
  - `findByUrl(cleanedUrl)` instead of `findByUrl(formatted)`
  - `findByUrl(resolvedUrl)` → also clean the resolved URL: `findByUrl(cleanUrl(resolvedUrl))`
- **After platform/domain extraction** (around line 148-166), integrate thumbnail validation:
  ```
  const validImage = getValidThumbnail(pImage, domain);
  const finalImage = validImage || `https://icons.duckduckgo.com/ip3/${domain}.ico`;
  ```
- Use `finalImage` in `previewData.image`
- Set `previewData.favicon` to the DuckDuckGo favicon URL
- **Add defensive try/catch** around `new URL(resolvedUrl)` at line 148
- **Add logging** at each step (see logging section below)

### 4. Update: `app/addlink.tsx` — Integrate Cleaning + Validation + Logging

Same changes as quicksave.tsx in the `analyzeUrl()` function (around line 124-231):
- **After validation** (line 138), add: `const cleanedUrl = cleanUrl(validation.url!);`
- **Use `cleanedUrl`** for all downstream operations
- **Integrate thumbnail validation** after platform extraction (around line 200-219)
- **Add defensive try/catch** around `new URL(resolvedUrl)` at line 200
- **Add logging** at each step

### 5. Update: `utils/urlResolver.ts` — Add Defensive Logging

- Add `console.log` for input URL length
- Add `console.log` for each fetch attempt (HEAD/GET) and response status
- Add `console.log` for the resolved URL before returning
- Log errors with full context in catch blocks

### 6. Update: `utils/linkPreview.ts` — Add Defensive Logging

- Add `console.log` in `fetchHeadOnly` showing URL, response status, and buffer size
- Add `console.log` in `parseHead` showing which path was taken (regex vs cheerio)
- Add try/catch around the streaming reader loop

### 7. Update: `utils/oEmbed.ts` — Add Logging

- Add `console.log` in `findProvider` showing hostname extraction

### 8. Update: `utils/db.ts` — Add Logging

- Add `console.log` in `findByUrl` showing the URL being queried
- Add `console.log` in `saveLinkWithDuplicateCheck` showing the URL being saved

## File Change Summary

| File | Action | What Changes |
|------|--------|-------------|
| `utils/urlCleaner.ts` | **NEW** | `cleanUrl()` function with tracking param blocklist |
| `utils/imageValidator.ts` | **NEW** | `getValidThumbnail()` with CDN expiry detection |
| `app/quicksave.tsx` | **MODIFY** | Use cleaned URL, validate thumbnail, add logging |
| `app/addlink.tsx` | **MODIFY** | Use cleaned URL, validate thumbnail, add logging |
| `utils/urlResolver.ts` | **MODIFY** | Add step-by-step logging |
| `utils/linkPreview.ts` | **MODIFY** | Add streaming parser logging |
| `utils/oEmbed.ts` | **MODIFY** | Add hostname extraction logging |
| `utils/db.ts` | **MODIFY** | Add query logging |

## Expected Behavior After Fix

1. User shares `https://app.emergent.sh/landing/?utm_source=google&gclid=ABC...`
2. App cleans it to `https://app.emergent.sh/landing/`
3. All processing (resolve, fetch, save) uses the clean URL
4. If the page's og:image has CDN expiry params → DuckDuckGo favicon is used as thumbnail instead
5. Database stores the clean URL (no tracking params)
6. Same link shared from different ad campaigns → correctly detected as duplicate

## Monitoring via Logcat

```bash
adb logcat | grep -E '\[cleanUrl\]|\[imageValidator\]|\[resolveUrl\]|\[quicksave\]|\[addlink\]|\[fetchHeadOnly\]|\[fetchOEmbed\]|\[findByUrl\]|\[linkPreview\]|\[platform\]'
```

## Tradeoffs

- **Tracking params are lost permanently** — If the user ever needs to know which ad campaign a link came from, that info is gone. This is acceptable per user request.
- **Some meaningful params might get stripped** — The blocklist is conservative but could accidentally remove params that some sites use for content identification. We can refine the blocklist based on real-world feedback.
- **CDN expiry detection is heuristic-based** — We check for common patterns but can't guarantee 100% accuracy. False positives (clean URLs flagged as expired) would cause unnecessary favicon fallbacks, which is a minor visual degradation, not a functional issue.
