import { Parser, DomHandler } from 'htmlparser2';
import { findAll, getElementsByTagName, getAttributeValue, textContent } from 'domutils';
import normalizeUrl from 'normalize-url';
import { getHeadersWithUserAgent } from './userAgentManager';
import { decodeHtmlEntities } from './sanitizeText';
import { TTLCache } from './cache';
import i18n from '../locales';

const HEAD_END_RE = /<\/head\s*>/i;
const BUFFER_LIMIT = 65536; // 64KB safety cap
const FETCH_TIMEOUT = 10000; // 10s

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
}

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
const FAVICON_RE         = /<link[^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]+href=["']([^"']+)["']/i;
const FAVICON_RE_ALT     = /<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon)["']/i;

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

async function fetchHeadOnly(url: string): Promise<string> {
  let controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

  const makeHeaders = () => {
    const h = getHeadersWithUserAgent();
    h['Accept-Encoding'] = 'identity';
    return h;
  };

  console.log('[fetchHeadOnly] ▶ URL:', url);

  try {
    let response: Response;
    let headers = makeHeaders();

    try {
      response = await fetch(url, {
        signal: controller.signal,
        headers,
        redirect: 'follow',
      });
    } catch {
      console.log('[fetchHeadOnly] first attempt failed, retrying with fresh controller');
      clearTimeout(timer);
      controller = new AbortController();
      timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
      headers = makeHeaders();
      try {
        response = await fetch(url, {
          signal: controller.signal,
          headers,
          redirect: 'follow',
        });
      } catch (retryErr) {
        console.warn('[fetchHeadOnly] retry also failed:', retryErr);
        throw retryErr;
      }
    }

    console.log('[fetchHeadOnly] attempt status:', response.status);

    if (!response.ok) {
      headers = makeHeaders();
      response = await fetch(url, {
        signal: controller.signal,
        headers,
        redirect: 'follow',
      });
      console.log('[fetchHeadOnly] rotated UA retry status:', response.status);
    }

    if (!response.body) {
      console.log('[fetchHeadOnly] no response.body, falling back to text()');
      const fullText = await response.text();
      const headMatch = fullText.match(HEAD_END_RE);
      if (headMatch) {
        return fullText.substring(0, headMatch.index! + headMatch[0].length);
      }
      return fullText.substring(0, BUFFER_LIMIT);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    let totalLen = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        chunks.push(chunk);
        totalLen += chunk.length;

        // Check only the tail to avoid O(n²) full-buffer regex on every chunk
        const tail = chunks.length > 1 ? chunks[chunks.length - 2] + chunk : chunk;
        if (HEAD_END_RE.test(tail)) {
          controller.abort();
          console.log('[fetchHeadOnly] found </head>, total size:', totalLen);
          return chunks.join('');
        }

        if (totalLen > BUFFER_LIMIT) {
          controller.abort();
          console.log('[fetchHeadOnly] hit buffer limit:', totalLen);
          return chunks.join('');
        }
      }
    } finally {
      reader.releaseLock();
    }

    return chunks.join('');
  } catch (e) {
    console.warn('[fetchHeadOnly] ✗ error:', e);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ── URL helper ──────────────────────────────────────────────────────────────

function resolveUrlRelative(relative: string, baseUrl: string): string {
  try {
    return new URL(relative, baseUrl).href;
  } catch {
    return relative;
  }
}

// ── Regex extraction (fast path) ────────────────────────────────────────────

function extractWithRegex(head: string, url: string): LinkPreviewResult {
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

  // Favicon
  const favicons: string[] = [];
  const favicon = head.match(FAVICON_RE) || head.match(FAVICON_RE_ALT);
  if (favicon?.[1]?.trim()) {
    favicons.push(resolveUrlRelative(decodeHtmlEntities(favicon[1].trim()), url));
  }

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

function linkAttr(dom: ReturnType<typeof parseHtml>, relValue: string): string {
  const links = findAll(
    el => el.type === 'tag' && el.name === 'link'
      && (getAttributeValue(el, 'rel') ?? '').split(/\s+/).some(r => r === relValue),
    dom
  );
  return links[0] ? (getAttributeValue(links[0], 'href') ?? '') : '';
}

function extractWithHtmlParser(head: string, url: string): LinkPreviewResult {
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

    const favicons: string[] = [];
    const faviconHref = linkAttr(dom, 'apple-touch-icon')
      || linkAttr(dom, 'icon')
      || linkAttr(dom, 'shortcut icon');
    if (faviconHref) favicons.push(resolveUrlRelative(faviconHref, url));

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

function parseHead(head: string, url: string): LinkPreviewResult {
  console.log('[parseHead] head length:', head.length);

  const regexResult = extractWithRegex(head, url);
  const jsonLd = extractFromJsonLd(head, url);

  // Merge JSON-LD into any gaps left by regex
  const merged: LinkPreviewResult = {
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
  let head: string;
  try {
    head = await fetchHeadOnly(url);
  } catch {
    console.warn('[fetchLinkMetadata] fetchHeadOnly failed, returning defaults');
    return { title: i18n.t('notifications.fallbackTitle'), description: '', images: [], favicons: [] };
  }

  const result = parseHead(head, url);
  console.log('[fetchLinkMetadata] ◀ title:', result.title, '| author:', result.author, '| images:', result.images.length, '| favicons:', result.favicons.length);

  cache.set(cacheKey, result);
  return result;
}

export function fetchLinkMetadata(url: string): Promise<LinkPreviewResult> {
  console.log('[fetchLinkMetadata] ▶ URL:', url);

  let cacheKey = url;
  try { cacheKey = normalizeUrl(url, { stripWWW: false, removeTrailingSlash: false }); } catch {}

  const cached = cache.get(cacheKey);
  if (cached) {
    console.log('[fetchLinkMetadata] cache hit');
    return Promise.resolve(cached);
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
