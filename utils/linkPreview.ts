import { load } from 'cheerio';
import { resolveDNSHost } from './dnsResolver';
import { getHeadersWithUserAgent } from './userAgentManager';
import { decodeHtmlEntities } from './sanitizeText';
import i18n from '../locales';

const HEAD_END_RE = /<\/head\s*>/i;
const BUFFER_LIMIT = 65536; // 64KB safety cap
const CACHE_TTL = 3_600_000; // 1 hour
const FETCH_TIMEOUT = 10000; // 10s

// ── Cache ───────────────────────────────────────────────────────────────────

interface CacheEntry<T> {
  data: T;
  expires: number;
}

const cache = new Map<string, CacheEntry<LinkPreviewResult>>();

// ── Types ───────────────────────────────────────────────────────────────────

export interface LinkPreviewResult {
  title: string;
  description: string;
  images: string[];
  favicons: string[];
}

// ── Regex patterns (fast path) ──────────────────────────────────────────────

const OG_TITLE_RE = /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i;
const OG_DESC_RE = /<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']+)["']/i;
const OG_IMAGE_RE = /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i;
const META_DESC_RE = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i;
const TITLE_TAG_RE = /<title[^>]*>([\s\S]*?)<\/title>/i;
const FAVICON_RE = /<link[^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]+href=["']([^"']+)["']/i;
const FAVICON_RE_ALT = /<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon)["']/i;

// ── Streaming fetch ─────────────────────────────────────────────────────────

async function fetchHeadOnly(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

  const defaultHeaders = {
    'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Encoding': 'identity',
  };

  console.log('[fetchHeadOnly] ▶ URL:', url);

  try {
    let response = await fetch(url, {
      signal: controller.signal,
      headers: defaultHeaders,
      redirect: 'follow',
    });

    console.log('[fetchHeadOnly] first attempt status:', response.status);

    if (!response.ok) {
      const rotatedHeaders = getHeadersWithUserAgent();
      rotatedHeaders['Accept-Encoding'] = 'identity';
      response = await fetch(url, {
        signal: controller.signal,
        headers: rotatedHeaders,
        redirect: 'follow',
      });
      console.log('[fetchHeadOnly] rotated UA attempt status:', response.status);
    }

    // If response.body is not available (older RN), fall back to text()
    if (!response.body) {
      console.log('[fetchHeadOnly] no response.body, falling back to text()');
      const fullText = await response.text();
      const headMatch = fullText.match(HEAD_END_RE);
      if (headMatch) {
        console.log('[fetchHeadOnly] found </head> at index:', headMatch.index);
        return fullText.substring(0, headMatch.index! + headMatch[0].length);
      }
      console.log('[fetchHeadOnly] no </head> found, returning first', BUFFER_LIMIT, 'chars');
      return fullText.substring(0, BUFFER_LIMIT);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        if (HEAD_END_RE.test(buffer)) {
          controller.abort();
          console.log('[fetchHeadOnly] found </head>, buffer size:', buffer.length);
          return buffer;
        }

        if (buffer.length > BUFFER_LIMIT) {
          controller.abort();
          console.log('[fetchHeadOnly] hit buffer limit, buffer size:', buffer.length);
          return buffer;
        }
      }
    } finally {
      reader.releaseLock();
    }

    console.log('[fetchHeadOnly] stream ended naturally, buffer size:', buffer.length);
    return buffer;
  } catch (e) {
    console.warn('[fetchHeadOnly] ✗ error:', e);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ── Regex extraction (fast path) ────────────────────────────────────────────

function resolveUrlRelative(relative: string, baseUrl: string): string {
  try {
    return new URL(relative, baseUrl).href;
  } catch {
    return relative;
  }
}

function extractWithRegex(head: string, url: string): LinkPreviewResult {
  let title = '';
  const ogTitle = head.match(OG_TITLE_RE);
  if (ogTitle && ogTitle[1]?.trim()) {
    title = decodeHtmlEntities(ogTitle[1].trim());
  } else {
    const titleTag = head.match(TITLE_TAG_RE);
    if (titleTag && titleTag[1]?.trim()) {
      title = decodeHtmlEntities(titleTag[1].trim().replace(/\s+/g, ' '));
    }
  }

  let description = '';
  const ogDesc = head.match(OG_DESC_RE);
  if (ogDesc && ogDesc[1]?.trim()) {
    description = decodeHtmlEntities(ogDesc[1].trim());
  } else {
    const metaDesc = head.match(META_DESC_RE);
    if (metaDesc && metaDesc[1]?.trim()) {
      description = decodeHtmlEntities(metaDesc[1].trim());
    }
  }

  const images: string[] = [];
  const ogImage = head.match(OG_IMAGE_RE);
  if (ogImage && ogImage[1]?.trim()) {
    images.push(resolveUrlRelative(decodeHtmlEntities(ogImage[1].trim()), url));
  }

  const favicons: string[] = [];
  const favicon = head.match(FAVICON_RE) || head.match(FAVICON_RE_ALT);
  if (favicon && favicon[1]?.trim()) {
    favicons.push(resolveUrlRelative(decodeHtmlEntities(favicon[1].trim()), url));
  }

  return { title, description, images, favicons };
}

// ── Cheerio fallback (slow path) ────────────────────────────────────────────

function extractWithCheerio(head: string, url: string): LinkPreviewResult {
  const doc = load(`<html><head>${head}</head><body></body></html>`, { baseURI: url });

  let title = doc(`meta[property="og:title"]`).attr('content')
    || doc(`meta[name="og:title"]`).attr('content')
    || doc('head > title').text().trim()
    || '';

  let description = doc(`meta[name="description"]`).attr('content')
    || doc(`meta[property="og:description"]`).attr('content')
    || '';

  const images: string[] = [];
  const ogImage = doc(`meta[property="og:image"]`).attr('content')
    || doc(`meta[name="og:image"]`).attr('content');
  if (ogImage) {
    images.push(resolveUrlRelative(ogImage, url));
  }

  const favicons: string[] = [];
  const favicon = doc('link[rel="icon"]').attr('href')
    || doc('link[rel="shortcut icon"]').attr('href')
    || doc('link[rel="apple-touch-icon"]').attr('href');
  if (favicon) {
    favicons.push(resolveUrlRelative(favicon, url));
  }

  return { title, description, images, favicons };
}

// ── Parse pipeline ──────────────────────────────────────────────────────────

function parseHead(head: string, url: string): LinkPreviewResult {
  console.log('[parseHead] head length:', head.length);
  const regexResult = extractWithRegex(head, url);

  if (regexResult.title && regexResult.favicons.length > 0) {
    console.log('[parseHead] using regex path, title:', regexResult.title);
    return regexResult;
  }

  console.log('[parseHead] regex missing title or favicon, falling back to cheerio');
  const cheerioResult = extractWithCheerio(head, url);
  return {
    title: regexResult.title || cheerioResult.title,
    description: regexResult.description || cheerioResult.description,
    images: regexResult.images.length ? regexResult.images : cheerioResult.images,
    favicons: regexResult.favicons.length ? regexResult.favicons : cheerioResult.favicons,
  };
}

// ── Public API ──────────────────────────────────────────────────────────────

export async function fetchLinkMetadata(url: string): Promise<LinkPreviewResult> {
  console.log('[fetchLinkMetadata] ▶ URL:', url);

  const cached = cache.get(url);
  if (cached && cached.expires > Date.now()) {
    console.log('[fetchLinkMetadata] cache hit');
    return cached.data;
  }
  console.log('[fetchLinkMetadata] cache miss');

  try {
    await resolveDNSHost(url);
  } catch {
    console.warn('[fetchLinkMetadata] DNS resolution failed, returning defaults');
    return { title: i18n.t('notifications.fallbackTitle'), description: '', images: [], favicons: [] };
  }

  let head: string;
  try {
    head = await fetchHeadOnly(url);
  } catch {
    console.warn('[fetchLinkMetadata] fetchHeadOnly failed, returning defaults');
    return { title: i18n.t('notifications.fallbackTitle'), description: '', images: [], favicons: [] };
  }

  const result = parseHead(head, url);
  console.log('[fetchLinkMetadata] ◀ title:', result.title, '| desc:', result.description?.slice(0, 80), '| images:', result.images.length, '| favicons:', result.favicons.length);

  cache.set(url, { data: result, expires: Date.now() + CACHE_TTL });

  return result;
}

export function clearLinkPreviewCache(): void {
  cache.clear();
}

export function getCacheSize(): number {
  return cache.size;
}
