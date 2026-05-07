# Link Preview Implementation Plan

## Full Pipeline

```
User pastes URL
      ↓
[Phase 1] Follow redirects → get final URL + detect dead link
      ↓
[Phase 2] HTTP status check → block/warn/allow
      ↓
[Phase 3] oEmbed match? → call official endpoint (best quality)
      ↓ (if no oEmbed provider)
[Phase 4] link-preview-js → parse OG/meta tags
      ↓ (if blocked/JS-heavy)
      Fallback: domain + DuckDuckGo favicon
      ↓
[Phase 5] Platform ID → map domain to known platform name + icon
      ↓
Save to links.json
```

---

## Phase 1 — Redirect Resolution

**Problem:** Masked links (bit.ly, t.co, affiliate links, tracking URLs) give you the wrapper, not the real page. Every downstream step — oEmbed, preview, platform ID — fails if you're working with the wrong URL.

**Steps:**
1. On URL input, fire a `HEAD` request and follow redirects
2. Capture the final resolved URL (after all hops)
3. Store both `originalUrl` (what the user pasted) and `url` (resolved final destination)
4. Detect common shortener domains for fast-path treatment: `bit.ly`, `t.co`, `tinyurl.com`, `ow.ly`, `rebrand.ly`, `short.io`, `buff.ly`, `goo.gl`, `cutt.ly`
5. Set a redirect chain limit (max 10 hops) and a timeout (5s) to guard against loops

**Edge cases:**
- Circular redirects → bail after limit
- Redirect to a different domain entirely (affiliate → product page)
- Some servers block HEAD — fall back to GET with `{ redirect: 'follow' }`

---

## Phase 2 — Broken Link Safeguard

**Problem:** User saves a URL that 404s, has expired, or is behind a paywall/login wall. Silent failures make the saved collection useless.

**Steps:**
1. After redirect resolution, check the final HTTP status code
2. Block saving on: `404`, `410 Gone`, `5xx`, connection timeout
3. Warn but allow saving on: `403 Forbidden`, `401 Unauthorized` (login-gated, still valid), `429 Too Many Requests`
4. Add a `status` field to the `Link` interface: `'ok' | 'dead' | 'unknown'`
5. Show a dead link badge on `LinkCard` if status is `'dead'`
6. On home screen load, re-ping links older than 7 days to refresh status (background, non-blocking)

---

## Phase 3 — oEmbed Layer

**Problem:** JS-heavy and bot-blocking platforms won't return useful HTML. oEmbed is their official metadata endpoint — best quality data, no scraping.

**Steps:**
1. Build a provider registry — map domain patterns to oEmbed endpoints
2. Check resolved URL against registry before any scraping
3. If matched, call the oEmbed endpoint — extract `title`, `thumbnail_url`, `author_name`, `provider_name`
4. `provider_name` from oEmbed becomes the platform source (no guessing needed)
5. Cache oEmbed responses in memory by URL for the session

**Provider Registry:**

| Provider | Domains | oEmbed Endpoint |
|---|---|---|
| YouTube | `youtube.com`, `youtu.be` | `https://www.youtube.com/oembed?url={url}&format=json` |
| Vimeo | `vimeo.com` | `https://vimeo.com/api/oembed.json?url={url}` |
| Twitter/X | `twitter.com`, `x.com` | `https://publish.twitter.com/oembed?url={url}` |
| Reddit | `reddit.com` | `https://www.reddit.com/oembed?url={url}` |
| TikTok | `tiktok.com` | `https://www.tiktok.com/oembed?url={url}` |
| Spotify | `open.spotify.com` | `https://open.spotify.com/oembed?url={url}` |
| SoundCloud | `soundcloud.com` | `https://soundcloud.com/oembed?url={url}&format=json` |
| Flickr | `flickr.com` | `https://www.flickr.com/services/oembed?url={url}&format=json` |
| Dailymotion | `dailymotion.com` | `https://www.dailymotion.com/services/oembed?url={url}&format=json` |
| Twitch | `twitch.tv` | `https://api.twitch.tv/v5/oembed?url={url}` (clips only) |
| Kickstarter | `kickstarter.com` | `https://www.kickstarter.com/services/oembed?url={url}` |
| Meetup | `meetup.com` | `https://api.meetup.com/oembed?url={url}` |
| Tumblr | `tumblr.com` | `https://www.tumblr.com/oembed/1.0?url={url}` |
| WordPress | `wordpress.com` | `https://public-api.wordpress.com/oembed/1.0?url={url}` |
| Codepen | `codepen.io` | `https://codepen.io/api/oembed?url={url}&format=json` |

---

## Phase 4 — link-preview-js + DuckDuckGo Favicon

**Problem:** Non-oEmbed sites still need title and preview image. The current manual regex scraper is fragile.

**Steps:**
1. Install `link-preview-js` (MIT, React Native compatible)
2. Replace the manual regex scraper in `addlink.tsx` with `getLinkPreview(url)`
3. Returns: `title`, `description`, `images[]`, `favicons[]`, `siteName`, `url`
4. Use `images[0]` as preview image
5. For favicon, use DuckDuckGo service (more reliable than whatever the page declares):
   ```
   https://icons.duckduckgo.com/ip3/${domain}.ico
   ```
6. If `link-preview-js` also fails → fall back to domain + favicon only

---

## Phase 5 — Platform / Source Identification

**Problem:** Just showing the domain is not rich enough. Users want to know "this is a YouTube video" or "this is a GitHub repo" at a glance.

**Steps:**
1. Build a domain → platform map (name + icon identifier)
2. For unknown domains → use raw domain as platform name, DuckDuckGo favicon as icon
3. Add `platform` field to `Link` interface
4. Show platform chip on `LinkCard` (replaces the plain domain chip)

**Platform Map:**

| Domain | Platform Name |
|---|---|
| `youtube.com`, `youtu.be` | YouTube |
| `github.com` | GitHub |
| `twitter.com`, `x.com` | X (Twitter) |
| `reddit.com` | Reddit |
| `instagram.com` | Instagram |
| `linkedin.com` | LinkedIn |
| `tiktok.com` | TikTok |
| `open.spotify.com` | Spotify |
| `netflix.com` | Netflix |
| `medium.com` | Medium |
| `notion.so` | Notion |
| `figma.com` | Figma |
| `stackoverflow.com` | Stack Overflow |
| `producthunt.com` | Product Hunt |
| `twitch.tv` | Twitch |
| `pinterest.com` | Pinterest |
| `dribbble.com` | Dribbble |
| `behance.net` | Behance |
| `devto` (`dev.to`) | DEV |
| `hashnode.com` | Hashnode |
| `substack.com` | Substack |
| `npr.org` | NPR |
| `soundcloud.com` | SoundCloud |
| `vimeo.com` | Vimeo |

---

## Interface Changes

```ts
interface Link {
  id: string
  url: string
  originalUrl?: string      // pre-redirect URL if different from resolved
  title: string
  description: string
  domain: string
  platform: string          // "YouTube", "GitHub", or raw domain
  image?: string
  favicon: string           // DuckDuckGo favicon URL
  status: 'ok' | 'dead' | 'unknown'
  createdAt: string
}
```
