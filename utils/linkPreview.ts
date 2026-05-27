import { Parser, DomHandler } from 'htmlparser2';
import { findAll, getElementsByTagName, getAttributeValue, textContent } from 'domutils';
import normalizeUrl from 'normalize-url';
import { decodeHtmlEntities } from './sanitizeText';
import { TTLCache } from './cache';
import { browserFetch, getCoherentNavigationHeaders } from './browserFetch';
import { getDomain } from './urlUtils';
import i18n from '../locales';

const BUFFER_LIMIT = 262144; // 256KB safety cap — modern sites (YouTube, GitHub, dev.to) routinely exceed 64KB <head>
const FETCH_TIMEOUT = 10000; // 10s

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
    // Meta-owned: serves og: tags to facebookexternalhit.
    domains: [
      'facebook.com', 'fb.com', 'fb.me', 'facebook.net',
      'instagram.com', 'instagr.am',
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

// Temporary shim — keeps fetchHeadOnly compilable until Task 3 rewrites it.
// Task 3 removes both this constant and its use site.
const META_OWNED_DOMAINS = new Set<string>();

// ── Cache ───────────────────────────────────────────────────────────────────

const cache = new TTLCache<LinkPreviewResult>(3_600_000, 500); // 1h TTL, max 500 entries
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
type ParsedHead = Pick<LinkPreviewResult, 'title' | 'description' | 'images' | 'favicons' | 'author'>;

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
        const rawImg = typeof item.image === 'string'
          ? item.image
          : ((item.image as Record<string, unknown>)?.url
            ?? (Array.isArray(item.image) ? String(item.image[0]) : ''));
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
  console.log('[fetchHeadOnly] ▶ URL:', url);

  const metaOwned = META_OWNED_DOMAINS.has(getDomain(url) ?? '');

  const makeBrowserRequest = () => browserFetch(url, {
    method: 'GET',
    timeoutMs: FETCH_TIMEOUT,
    headers: getCoherentNavigationHeaders({ 'Accept-Encoding': 'identity' }),
    maxBytes: BUFFER_LIMIT,
    stopMarker: '</head>',
  });

  const makeCrawlerRequest = () => browserFetch(url, {
    method: 'GET',
    timeoutMs: FETCH_TIMEOUT,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'identity',
    },
    maxBytes: BUFFER_LIMIT,
    stopMarker: '</head>',
  });

  // Meta-owned domains: try crawler headers first to get server-rendered
  // metadata. The browser headers with Sec-Fetch-* cause Meta to serve an
  // SPA shell with no <title> / og: tags.
  if (metaOwned) {
    try {
      const crawlerResult = await makeCrawlerRequest();
      console.log('[fetchHeadOnly] crawler attempt status:', crawlerResult.status);
      if (crawlerResult.status >= 200 && crawlerResult.status < 400) {
        return { body: crawlerResult.body, status: crawlerResult.status, finalUrl: crawlerResult.finalUrl || url };
      }
    } catch (e) {
      console.log('[fetchHeadOnly] crawler attempt failed:', e);
    }
    // Fall through to browser headers retry on failure
  }

  let result;
  try {
    result = await makeBrowserRequest();
  } catch (e) {
    if (__DEV__) console.log('[fetchHeadOnly] first attempt failed, retrying with fresh UA:', e);
    try {
      result = await makeBrowserRequest();
    } catch {
      return { body: '', status: 0, finalUrl: url };
    }
  }

  if (__DEV__) console.log('[fetchHeadOnly] attempt status:', result.status);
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
    console.warn('[extractWithHtmlParser] parse error:', e);
    return { title: '', description: '', images: [], favicons: [] };
  }
}

// ── Parse pipeline ──────────────────────────────────────────────────────────

function parseHead(head: string, url: string): ParsedHead {
  console.log('[parseHead] head length:', head.length);

  const regexResult = extractWithRegex(head, url);
  const jsonLd = extractFromJsonLd(head, url);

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
    console.log('[parseHead] using regex+jsonld path, title:', merged.title);
    return merged;
  }

  console.log('[parseHead] regex missing title or favicon, falling back to htmlparser2');
  const cheerioResult = extractWithHtmlParser(head, url);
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
  } catch {
    console.warn('[fetchLinkMetadata] fetchHeadOnly failed, returning defaults');
    return {
      title: i18n.t('notifications.fallbackTitle'),
      description: '',
      images: [],
      favicons: [],
      resolvedUrl: url,
      httpStatus: 0,
    };
  }

  const result = parseHead(fetchResult.body, url);
  const full: LinkPreviewResult = {
    ...result,
    resolvedUrl: fetchResult.finalUrl,
    httpStatus: fetchResult.status,
  };

  console.log('[fetchLinkMetadata] ◀ title:', full.title, '| resolvedUrl:', full.resolvedUrl, '| httpStatus:', full.httpStatus);
  cache.set(cacheKey, full);
  return full;
}

export async function fetchLinkMetadata(url: string): Promise<LinkPreviewResult> {
  console.log('[fetchLinkMetadata] ▶ URL:', url);

  let cacheKey = url;
  try { cacheKey = normalizeUrl(url, { stripWWW: false, removeTrailingSlash: false }); } catch {}

  const cached = cache.get(cacheKey);
  if (cached) {
    console.log('[fetchLinkMetadata] cache hit');
    return cached;
  }

  // Dedup: return existing in-flight promise for the same URL
  const existing = inFlight.get(cacheKey);
  if (existing) {
    console.log('[fetchLinkMetadata] dedup: joining in-flight request');
    return existing;
  }

  const promise = _fetchLinkMetadata(url, cacheKey);
  inFlight.set(cacheKey, promise);
  promise.finally(() => inFlight.delete(cacheKey));
  return promise;
}
