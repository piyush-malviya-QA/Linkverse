import { Parser, DomHandler } from 'htmlparser2';
import { findAll, getElementsByTagName, getAttributeValue, textContent } from 'domutils';
import { decodeHtmlEntities } from './decodeHtmlEntities';
import { TTLCache, PersistentTTLCache, metadataCacheKey } from './cache';
import { browserFetch, getCoherentNavigationHeaders } from './browserFetch';
import { getDomain } from './urlUtils';
import { span, spanSync, note } from './perf';
import { isTimeoutError } from './urlResolver';
import i18n from '../locales';
import { log, captureLinkFetch } from './sentry';

const BUFFER_LIMIT = 524288; // 512KB — sites with massive inline CSS (Flipkart 260KB+ head) need headroom
const FETCH_TIMEOUT = 10000; // 10s
const RETRY_TIMEOUT = 4000; // 4s — shorter than the first attempt; see fetchHeadOnly's retry gate

// ── Unfurl UA policy ────────────────────────────────────────────────────────
// Some platforms gate SSR metadata on User-Agent: real browser UAs get an
// SPA login wall, but their own whitelisted unfurl bots get the og:-tagged
// HTML. Map domain → bot UA. Domains not in this table fall through to the
// default Cronet/Chrome navigation headers.

interface UnfurlBotPolicy {
  domains: string[];
  ua: string;
}

const UNFURL_BOT_POLICIES: UnfurlBotPolicy[] = [
  {
    // Meta-owned: serves og: tags to facebookexternalhit. Media CDNs
    // (fbsbx.com, fbcdn.net, cdninstagram.com) also gate the
    // /lookaside/crawler/media/ endpoint on UA — without the bot UA they
    // return an HTML JS-redirect instead of image bytes.
    domains: [
      'facebook.com', 'fb.com', 'fb.me', 'facebook.net',
      'fbsbx.com', 'fbcdn.net',
      'instagram.com', 'instagr.am', 'cdninstagram.com',
      'threads.net', 'threads.com',
      'messenger.com', 'm.me',
      'whatsapp.com', 'whatsapp.net',
      'meta.com', 'oculus.com',
      'workplace.com',
    ],
    ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  },
  {
    domains: ['twitter.com', 'x.com'],
    ua: 'Twitterbot/1.0',
  },
  {
    domains: ['linkedin.com'],
    ua: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  },
  {
    domains: ['slack.com'],
    ua: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  },
  {
    // Flipkart: serves SEO-friendly SSR HTML to Googlebot with
    // <title>, og:title and og:image. Real browser & other UAs
    // get a JS skeleton that only populates after client boot.
    domains: ['flipkart.com', 'fkrt.co', 'dl.flipkart.com'],
    ua: 'Googlebot/2.1 (+http://www.google.com/bot.html)',
  },
];

export function pickUnfurlBotUA(url: string): string | null {
  const domain = getDomain(url);
  if (!domain) return null;
  for (const policy of UNFURL_BOT_POLICIES) {
    if (policy.domains.some(d => domain === d || domain.endsWith('.' + d))) {
      return policy.ua;
    }
  }
  return null;
}

// ── Cache ───────────────────────────────────────────────────────────────────

const cache = new PersistentTTLCache<LinkPreviewResult>(3_600_000, 500, 'html'); // 1h memory TTL, max 500 entries, +24h disk layer
// Failures only — a fetch that timed out or came back non-2xx/3xx. Kept
// separate from `cache` (and never written to disk) so a transient failure
// can't get promoted to a 1h/24h "known good" result: see plan §3.1. Short
// TTL exists only to dedup an identical retry within the same session, not
// to stand in for a real result — callers treat a negative-cache hit exactly
// like a fresh failure (httpStatus 0/4xx/5xx, no title).
const negativeCache = new TTLCache<LinkPreviewResult>(90_000, 200);
const inFlight = new Map<string, Promise<LinkPreviewResult>>();

// ── Types ───────────────────────────────────────────────────────────────────

export interface LinkPreviewResult {
  title: string;
  description: string;
  images: string[];
  favicons: string[];
  author?: string;
  resolvedUrl: string;   // Cronet finalUrl after all redirects
  httpStatus: number;    // raw HTTP status code — caller classifies
}

/** Internal type used by HTML parsing helpers before network metadata is attached. */
export type ParsedHead = Pick<LinkPreviewResult, 'title' | 'description' | 'images' | 'favicons' | 'author'>;

// ── Regex helpers ───────────────────────────────────────────────────────────
// Each metaRe covers both attribute orderings: property/name before content, and content before property/name.

function metaRe(attr: string): RegExp {
  return new RegExp(
    `<meta[^>]+(?:` +
      `(?:property|name)=["']${attr}["'][^>]+content=["']([^"']+)["']` +
      `|content=["']([^"']+)["'][^>]+(?:property|name)=["']${attr}["']` +
    `)`,
    'i'
  );
}

function metaMatch(head: string, re: RegExp): string {
  const m = head.match(re);
  return m ? (m[1] ?? m[2] ?? '') : '';
}

// ── OG tag patterns ─────────────────────────────────────────────────────────

const OG_TITLE_RE        = metaRe('og:title');
const OG_DESC_RE         = metaRe('og:description');
const OG_IMAGE_RE        = metaRe('og:image');
const OG_ARTICLE_AUTH_RE = metaRe('og:article:author');
const META_DESC_RE       = metaRe('description');
const META_AUTHOR_RE     = metaRe('author');
const TITLE_TAG_RE       = /<title[^>]*>([\s\S]*?)<\/title>/i;
// A page can redirect relative-URL resolution away from its own address with
// <base href>. Without honouring it, a relative og:image/favicon on such a
// page resolves against the wrong origin and 404s. Only the first <base> is
// meaningful per the HTML spec.
const BASE_HREF_RE       = /<base\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i;
// Favicon parsing is handled by extractFaviconCandidates() below — it scans
// all <link> tags, filters by rel tokens (multi-token aware), and ranks by
// resolution. The old single-regex approach picked the first match (often a
// 16x16 shortcut icon) and missed common rel variants like
// "apple-touch-icon-precomposed", "mask-icon", and "alternate icon".
const LINK_TAG_RE        = /<link\b[^>]*\/?>/gi;

// ── Twitter Card patterns ───────────────────────────────────────────────────

const TW_TITLE_RE   = metaRe('twitter:title');
const TW_DESC_RE    = metaRe('twitter:description');
const TW_IMAGE_RE   = metaRe('twitter:image');
const TW_CREATOR_RE = metaRe('twitter:creator');

// ── JSON-LD ─────────────────────────────────────────────────────────────────

const JSONLD_RE = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i;

interface JsonLdData {
  title: string;
  description: string;
  image: string;
  author: string;
}

/**
 * schema.org `image` is polymorphic: a URL string, an ImageObject, or an array
 * of either. The previous inline handling passed non-strings straight to
 * `new URL()`, so an array of ImageObjects — the shape most CMSes emit —
 * produced the literal image URL "[object Object]".
 */
function jsonLdImageUrl(image: unknown): string {
  if (typeof image === 'string') return image;
  if (Array.isArray(image)) {
    for (const entry of image) {
      const url = jsonLdImageUrl(entry);
      if (url) return url;
    }
    return '';
  }
  if (image && typeof image === 'object') {
    const url = (image as Record<string, unknown>).url;
    if (typeof url === 'string') return url;
    // Some publishers nest it one level further: {"@type":"ImageObject","contentUrl":"..."}
    const contentUrl = (image as Record<string, unknown>).contentUrl;
    if (typeof contentUrl === 'string') return contentUrl;
  }
  return '';
}

function extractFromJsonLd(head: string, url: string): Partial<JsonLdData> {
  const match = head.match(JSONLD_RE);
  if (!match?.[1]) return {};
  try {
    const raw = JSON.parse(match[1]);
    const data = Array.isArray(raw) ? raw[0] : raw;
    if (!data || typeof data !== 'object') return {};

    const items: Record<string, unknown>[] = [];
    if (Array.isArray(data['@graph'])) {
      items.push(...data['@graph']);
    }
    items.push(data);

    const result: Partial<JsonLdData> = {};

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;

      if (!result.title) {
        result.title = String(item.headline || item.name || '');
      }
      if (!result.description) {
        result.description = String(item.description || '');
      }
      if (!result.image) {
        const rawImg = jsonLdImageUrl(item.image);
        if (rawImg) {
          try { result.image = new URL(rawImg, url).href; } catch { result.image = rawImg; }
        }
      }
      if (!result.author) {
        const authorObj = item.author as Record<string, unknown> | undefined;
        result.author = authorObj?.name
          ? String(authorObj.name)
          : (typeof item.author === 'string' ? item.author : '');
      }
    }

    return result;
  } catch {
    return {};
  }
}

// ── Streaming fetch ─────────────────────────────────────────────────────────

async function fetchHeadOnly(url: string): Promise<{ body: string; status: number; finalUrl: string }> {
  log('[fetchHeadOnly] ▶ URL:', url);

  const botUA = pickUnfurlBotUA(url);

  // No Accept-Encoding override here: Cronet is built with .enableBrotli(true)
  // (BrowserFetchModule.kt) and decompresses transparently before bytes reach
  // JS, so forcing 'identity' only cost bytes on the wire — 3-5x more for a
  // typical HTML head — for zero benefit, and made requests look less like a
  // real browser (relevant to bot-detection). See plan §6.1; the stop-marker
  // scan in BrowserFetchModule.kt runs on already-decompressed bytes, so it
  // is unaffected by this.
  const headers: Record<string, string> = botUA
    ? {
        'User-Agent': botUA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      }
    : getCoherentNavigationHeaders();

  const makeRequest = (timeoutMs: number) => browserFetch(url, {
    method: 'GET',
    timeoutMs,
    headers,
    maxBytes: BUFFER_LIMIT,
    stopMarker: '</head>',
  });

  note('html.ua', botUA ? 'bot' : 'browser');

  let result;
  try {
    result = await span('html.fetch', () => makeRequest(FETCH_TIMEOUT));
  } catch (e) {
    // Retry only a transient failure (DNS, connection reset — a fresh
    // attempt has a real chance of succeeding) with a shorter 4s timeout.
    // A timeout means the host took the full 10s and didn't answer; retrying
    // with the SAME 10s budget (the previous behaviour) bought 20s of
    // blocked UI for zero new information on a host that just isn't
    // answering.
    if (isTimeoutError(e)) {
      note('html.retried', false);
      if (__DEV__) log('[fetchHeadOnly] timed out, not retrying:', e);
      return { body: '', status: 0, finalUrl: url };
    }
    if (__DEV__) log('[fetchHeadOnly] first attempt failed, retrying:', e);
    note('html.retried', true);
    try {
      result = await span('html.fetch.retry', () => makeRequest(RETRY_TIMEOUT));
    } catch {
      return { body: '', status: 0, finalUrl: url };
    }
  }

  if (__DEV__) log('[fetchHeadOnly] attempt status:', result.status, 'ua:', botUA ? 'bot' : 'browser');
  return { body: result.body, status: result.status, finalUrl: result.finalUrl || url };
}

// ── URL helper ──────────────────────────────────────────────────────────────

function resolveUrlRelative(relative: string, baseUrl: string): string {
  try {
    return new URL(relative, baseUrl).href;
  } catch {
    return relative;
  }
}

/** Resolves the effective base for every relative URL on the page: the
 * page's own address, unless it declares <base href> — in which case that
 * (itself resolved against the page URL, in case it's also relative) wins. */
function resolveEffectiveBase(head: string, url: string): string {
  const m = head.match(BASE_HREF_RE);
  const href = m?.[1]?.trim();
  return href ? resolveUrlRelative(decodeHtmlEntities(href), url) : url;
}

// ── Favicon candidate scan ──────────────────────────────────────────────────
// Rank apple-touch-icon-precomposed (highest-res variant) above apple-touch-icon
// (typically 180x180), above mask-icon (Safari pinned SVG), above icon, above
// the legacy shortcut-only rel.
const FAVICON_REL_RANK: Record<string, number> = {
  'apple-touch-icon-precomposed': 5,
  'apple-touch-icon': 4,
  'mask-icon': 3,
  'icon': 2,
  'shortcut': 1,
};

function parseAttr(tag: string, attr: string): string | undefined {
  const re = new RegExp(`\\b${attr}=["']([^"']+)["']`, 'i');
  return tag.match(re)?.[1];
}

function parseSizesDim(sizes: string | undefined): number {
  if (!sizes) return 0;
  if (/\bany\b/i.test(sizes)) return 9999;
  let max = 0;
  for (const m of sizes.matchAll(/(\d+)x(\d+)/gi)) {
    const dim = Math.max(parseInt(m[1], 10), parseInt(m[2], 10));
    if (dim > max) max = dim;
  }
  return max;
}

function extractFaviconCandidates(head: string, url: string): string[] {
  const ranked: { href: string; rank: number; size: number }[] = [];
  for (const m of head.matchAll(LINK_TAG_RE)) {
    const tag = m[0];
    const rel = parseAttr(tag, 'rel');
    const href = parseAttr(tag, 'href');
    if (!rel || !href) continue;
    let bestRank = 0;
    for (const tok of rel.toLowerCase().split(/\s+/)) {
      const r = FAVICON_REL_RANK[tok];
      if (r && r > bestRank) bestRank = r;
    }
    if (bestRank === 0) continue;
    ranked.push({
      href: resolveUrlRelative(decodeHtmlEntities(href.trim()), url),
      rank: bestRank,
      size: parseSizesDim(parseAttr(tag, 'sizes')),
    });
  }
  ranked.sort((a, b) => b.rank - a.rank || b.size - a.size);
  // De-duplicate while preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of ranked) {
    if (!seen.has(c.href)) { seen.add(c.href); out.push(c.href); }
  }
  return out;
}

// ── Regex extraction (fast path) ────────────────────────────────────────────

function extractWithRegex(head: string, url: string): ParsedHead {
  // Title: og:title → twitter:title → <title>
  const rawTitle = metaMatch(head, OG_TITLE_RE) || metaMatch(head, TW_TITLE_RE);
  const title = rawTitle
    ? decodeHtmlEntities(rawTitle.trim())
    : (() => {
        const t = head.match(TITLE_TAG_RE);
        return t?.[1]?.trim() ? decodeHtmlEntities(t[1].trim().replace(/\s+/g, ' ')) : '';
      })();

  // Description: og:description → twitter:description → meta description
  const rawDesc = metaMatch(head, OG_DESC_RE)
    || metaMatch(head, TW_DESC_RE)
    || metaMatch(head, META_DESC_RE);
  const description = rawDesc ? decodeHtmlEntities(rawDesc.trim()) : '';

  // Image: og:image → twitter:image
  const images: string[] = [];
  const rawImage = metaMatch(head, OG_IMAGE_RE) || metaMatch(head, TW_IMAGE_RE);
  if (rawImage?.trim()) {
    images.push(resolveUrlRelative(decodeHtmlEntities(rawImage.trim()), url));
  }

  // Favicon — collect all candidates, ranked by resolution preference
  const favicons = extractFaviconCandidates(head, url);

  // Author: twitter:creator → og:article:author → meta author
  const rawAuthor = metaMatch(head, TW_CREATOR_RE)
    || metaMatch(head, OG_ARTICLE_AUTH_RE)
    || metaMatch(head, META_AUTHOR_RE);
  const author = rawAuthor ? decodeHtmlEntities(rawAuthor.trim()) : undefined;

  return { title, description, images, favicons, author };
}

// ── htmlparser2 fallback (slow path) ────────────────────────────────────────

function parseHtml(html: string) {
  const handler = new DomHandler();
  const parser = new Parser(handler, { decodeEntities: true });
  parser.write(html);
  parser.end();
  return handler.dom;
}

function metaAttr(dom: ReturnType<typeof parseHtml>, attr: string, value: string): string {
  const metas = findAll(
    el => el.type === 'tag' && el.name === 'meta'
      && (getAttributeValue(el, 'property') === value || getAttributeValue(el, 'name') === value),
    dom
  );
  return metas[0] ? (getAttributeValue(metas[0], 'content') ?? '') : '';
}

function extractWithHtmlParser(head: string, url: string): ParsedHead {
  try {
    const dom = parseHtml(`<html><head>${head}</head><body></body></html>`);

    const title = metaAttr(dom, 'property', 'og:title')
      || metaAttr(dom, 'name', 'twitter:title')
      || (() => {
          const titleEls = getElementsByTagName('title', dom);
          return titleEls[0] ? textContent(titleEls[0]).trim() : '';
        })();

    const description = metaAttr(dom, 'property', 'og:description')
      || metaAttr(dom, 'name', 'twitter:description')
      || metaAttr(dom, 'name', 'description');

    const images: string[] = [];
    const ogImage = metaAttr(dom, 'property', 'og:image')
      || metaAttr(dom, 'name', 'twitter:image');
    if (ogImage) images.push(resolveUrlRelative(ogImage, url));

    // Reuse the regex-based candidate scan — it handles multi-token rel,
    // sizes ranking, and apple-touch-icon-precomposed.
    const favicons = extractFaviconCandidates(head, url);

    const author = metaAttr(dom, 'name', 'twitter:creator')
      || metaAttr(dom, 'property', 'og:article:author')
      || metaAttr(dom, 'name', 'author')
      || undefined;

    return { title, description, images, favicons, author: author || undefined };
  } catch (e) {
    captureLinkFetch(e, url);
    return { title: '', description: '', images: [], favicons: [] };
  }
}

// ── Parse pipeline ──────────────────────────────────────────────────────────

/**
 * Extract metadata from a page's <head>. Exported so the offline parser suite
 * can assert extraction against fixture HTML without a network round trip —
 * the SSRF guard blocks loopback, so a local fixture server is not an option.
 */
export function parseHead(head: string, url: string): ParsedHead {
  log('[parseHead] head length:', head.length);

  const baseUrl = resolveEffectiveBase(head, url);
  const regexResult = extractWithRegex(head, baseUrl);
  const jsonLd = extractFromJsonLd(head, baseUrl);

  // Merge JSON-LD into any gaps left by regex
  const merged: ParsedHead = {
    title: regexResult.title || jsonLd.title || '',
    description: regexResult.description || jsonLd.description || '',
    images: regexResult.images.length
      ? regexResult.images
      : jsonLd.image ? [jsonLd.image] : [],
    favicons: regexResult.favicons,
    author: regexResult.author || jsonLd.author || undefined,
  };

  if (merged.title && merged.favicons.length > 0) {
    log('[parseHead] using regex+jsonld path, title:', merged.title);
    note('parse.path', 'regex');
    return merged;
  }

  note('parse.path', 'htmlparser2');
  log('[parseHead] regex missing title or favicon, falling back to htmlparser2');
  const cheerioResult = extractWithHtmlParser(head, baseUrl);
  return {
    title: merged.title || cheerioResult.title,
    description: merged.description || cheerioResult.description,
    images: merged.images.length ? merged.images : cheerioResult.images,
    favicons: merged.favicons.length ? merged.favicons : cheerioResult.favicons,
    author: merged.author || cheerioResult.author,
  };
}

// ── Public API ──────────────────────────────────────────────────────────────

async function _fetchLinkMetadata(url: string, cacheKey: string): Promise<LinkPreviewResult> {
  let fetchResult: { body: string; status: number; finalUrl: string };
  try {
    fetchResult = await fetchHeadOnly(url);
  } catch (e) {
    captureLinkFetch(e, url);
    const failed: LinkPreviewResult = {
      title: i18n.t('notifications.fallbackTitle'),
      description: '',
      images: [],
      favicons: [],
      resolvedUrl: url,
      httpStatus: 0,
    };
    negativeCache.set(cacheKey, failed);
    return failed;
  }

  note('html.bodyBytes', fetchResult.body.length);
  const result = spanSync('html.parse', () => parseHead(fetchResult.body, url));
  const full: LinkPreviewResult = {
    ...result,
    resolvedUrl: fetchResult.finalUrl,
    httpStatus: fetchResult.status,
  };

  log('[fetchLinkMetadata] ◀ title:', full.title, '| resolvedUrl:', full.resolvedUrl, '| httpStatus:', full.httpStatus);

  // Only a genuine 2xx/3xx response is worth remembering for an hour (memory)
  // or a day (disk) — a timed-out or blocked fetch (httpStatus 0, or the
  // soft-failure shape fetchHeadOnly returns after its own retry gives up)
  // would otherwise get pinned as "the" result for every save/edit of this
  // URL until the TTL expires. See plan §3.1.
  if (full.httpStatus >= 200 && full.httpStatus < 400) {
    await cache.setAsync(cacheKey, full);
  } else {
    negativeCache.set(cacheKey, full);
  }
  return full;
}

export interface FetchMetadataOptions {
  /** Skip the memory/disk/negative caches and re-fetch the page. The fresh
   * result is still written back. Used by utils/refreshLinkImage.ts, where a
   * cached result could hand back the same expired image URL. */
  bypassCache?: boolean;
}

export async function fetchLinkMetadata(url: string, opts: FetchMetadataOptions = {}): Promise<LinkPreviewResult> {
  log('[fetchLinkMetadata] ▶ URL:', url);

  const cacheKey = metadataCacheKey(url);

  const cached = opts.bypassCache ? undefined : await cache.getAsync(cacheKey);
  if (cached) {
    note('html.cache', 'hit');
    log('[fetchLinkMetadata] cache hit');
    return cached;
  }

  const negCached = opts.bypassCache ? undefined : negativeCache.get(cacheKey);
  if (negCached) {
    note('html.cache', 'negative-hit');
    log('[fetchLinkMetadata] negative-cache hit, not re-fetching yet');
    return negCached;
  }

  // Dedup: return existing in-flight promise for the same URL
  const existing = inFlight.get(cacheKey);
  if (existing) {
    note('html.cache', 'inflight');
    log('[fetchLinkMetadata] dedup: joining in-flight request');
    return existing;
  }

  note('html.cache', 'miss');

  const promise = _fetchLinkMetadata(url, cacheKey);
  inFlight.set(cacheKey, promise);
  promise.finally(() => inFlight.delete(cacheKey));
  return promise;
}
