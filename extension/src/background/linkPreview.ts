import { Parser, DomHandler } from 'htmlparser2'
import { findAll, getElementsByTagName, getAttributeValue, textContent } from 'domutils'
import normalizeUrl from 'normalize-url'
import { decodeHtmlEntities } from '@app/utils/sanitizeText'
import { TTLCache } from '@app/utils/cache'
import { getDomain } from '@app/utils/urlUtils'

const BUFFER_LIMIT = 524_288  // 512 KB
const FETCH_TIMEOUT = 10_000  // 10 s
const FALLBACK_TITLE = 'Link'

// ── Unfurl UA policy (same table as utils/linkPreview.ts) ────────────────────

interface UnfurlBotPolicy { domains: string[]; ua: string }

const UNFURL_BOT_POLICIES: UnfurlBotPolicy[] = [
  {
    domains: [
      'facebook.com','fb.com','fb.me','facebook.net','fbsbx.com','fbcdn.net',
      'instagram.com','instagr.am','cdninstagram.com','threads.net','threads.com',
      'messenger.com','m.me','whatsapp.com','whatsapp.net','meta.com','oculus.com','workplace.com',
    ],
    ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  },
  { domains: ['twitter.com','x.com'], ua: 'Twitterbot/1.0' },
  { domains: ['linkedin.com'], ua: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)' },
  { domains: ['slack.com'], ua: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)' },
  { domains: ['flipkart.com','fkrt.co','dl.flipkart.com'], ua: 'Googlebot/2.1 (+http://www.google.com/bot.html)' },
]

export function pickUnfurlBotUA(url: string): string | null {
  const domain = getDomain(url)
  if (!domain) return null
  for (const policy of UNFURL_BOT_POLICIES) {
    if (policy.domains.some(d => domain === d || domain.endsWith('.' + d))) return policy.ua
  }
  return null
}

// ── Cache ────────────────────────────────────────────────────────────────────

const metaCache = new TTLCache<LinkPreviewResult>(3_600_000, 500)
const inFlight = new Map<string, Promise<LinkPreviewResult>>()

// ── Types ────────────────────────────────────────────────────────────────────

export interface LinkPreviewResult {
  title: string
  description: string
  images: string[]
  favicons: string[]
  author?: string
  resolvedUrl: string
  httpStatus: number
}

type ParsedHead = Pick<LinkPreviewResult, 'title' | 'description' | 'images' | 'favicons' | 'author'>

// ── Regex helpers (same patterns as app) ─────────────────────────────────────

function metaRe(attr: string): RegExp {
  return new RegExp(
    `<meta[^>]+(?:(?:property|name)=["']${attr}["'][^>]+content=["']([^"']+)["']` +
    `|content=["']([^"']+)["'][^>]+(?:property|name)=["']${attr}["'])`,
    'i'
  )
}
function metaMatch(head: string, re: RegExp): string {
  const m = head.match(re)
  return m ? (m[1] ?? m[2] ?? '') : ''
}

const OG_TITLE_RE        = metaRe('og:title')
const OG_DESC_RE         = metaRe('og:description')
const OG_IMAGE_RE        = metaRe('og:image')
const OG_ARTICLE_AUTH_RE = metaRe('og:article:author')
const META_DESC_RE       = metaRe('description')
const META_AUTHOR_RE     = metaRe('author')
const TITLE_TAG_RE       = /<title[^>]*>([\s\S]*?)<\/title>/i
const LINK_TAG_RE        = /<link\b[^>]*\/?>/gi
const TW_TITLE_RE        = metaRe('twitter:title')
const TW_DESC_RE         = metaRe('twitter:description')
const TW_IMAGE_RE        = metaRe('twitter:image')
const TW_CREATOR_RE      = metaRe('twitter:creator')
const JSONLD_RE          = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i

// ── URL helper ───────────────────────────────────────────────────────────────

function resolveRelative(relative: string, base: string): string {
  try { return new URL(relative, base).href } catch { return relative }
}

// ── Favicon ranking ──────────────────────────────────────────────────────────

const FAVICON_RANK: Record<string, number> = {
  'apple-touch-icon-precomposed': 5, 'apple-touch-icon': 4,
  'mask-icon': 3, 'icon': 2, 'shortcut': 1,
}

function parseAttr(tag: string, attr: string): string | undefined {
  return tag.match(new RegExp(`\\b${attr}=["']([^"']+)["']`, 'i'))?.[1]
}

function parseSizesDim(sizes: string | undefined): number {
  if (!sizes) return 0
  if (/\bany\b/i.test(sizes)) return 9999
  let max = 0
  for (const m of sizes.matchAll(/(\d+)x(\d+)/gi)) {
    const dim = Math.max(parseInt(m[1], 10), parseInt(m[2], 10))
    if (dim > max) max = dim
  }
  return max
}

function extractFaviconCandidates(head: string, url: string): string[] {
  const ranked: { href: string; rank: number; size: number }[] = []
  for (const m of head.matchAll(LINK_TAG_RE)) {
    const tag = m[0]
    const rel = parseAttr(tag, 'rel')
    const href = parseAttr(tag, 'href')
    if (!rel || !href) continue
    let bestRank = 0
    for (const tok of rel.toLowerCase().split(/\s+/)) {
      const r = FAVICON_RANK[tok]
      if (r && r > bestRank) bestRank = r
    }
    if (bestRank === 0) continue
    ranked.push({
      href: resolveRelative(decodeHtmlEntities(href.trim()), url),
      rank: bestRank,
      size: parseSizesDim(parseAttr(tag, 'sizes')),
    })
  }
  ranked.sort((a, b) => b.rank - a.rank || b.size - a.size)
  const seen = new Set<string>()
  return ranked.filter(c => { if (seen.has(c.href)) return false; seen.add(c.href); return true }).map(c => c.href)
}

// ── JSON-LD ──────────────────────────────────────────────────────────────────

function extractFromJsonLd(head: string, url: string): Partial<{ title: string; description: string; image: string; author: string }> {
  const match = head.match(JSONLD_RE)
  if (!match?.[1]) return {}
  try {
    const raw = JSON.parse(match[1])
    const data = Array.isArray(raw) ? raw[0] : raw
    if (!data || typeof data !== 'object') return {}
    const items = Array.isArray((data as Record<string, unknown>)['@graph']) ? [...(data as Record<string, unknown[]>)['@graph'], data] : [data]
    const result: Partial<{ title: string; description: string; image: string; author: string }> = {}
    for (const item of items as Record<string, unknown>[]) {
      if (!result.title) result.title = String(item.headline ?? item.name ?? '')
      if (!result.description) result.description = String(item.description ?? '')
      if (!result.image) {
        const img = typeof item.image === 'string' ? item.image
          : ((item.image as Record<string, unknown>)?.url ?? (Array.isArray(item.image) ? String(item.image[0]) : ''))
        if (img) { try { result.image = new URL(String(img), url).href } catch { result.image = String(img) } }
      }
      if (!result.author) {
        const authorObj = item.author as Record<string, unknown> | undefined
        result.author = authorObj?.name ? String(authorObj.name)
          : (typeof item.author === 'string' ? item.author : '')
      }
    }
    return result
  } catch { return {} }
}

// ── Regex extraction (fast path) ─────────────────────────────────────────────

function extractWithRegex(head: string, url: string): ParsedHead {
  const rawTitle = metaMatch(head, OG_TITLE_RE) || metaMatch(head, TW_TITLE_RE)
  const title = rawTitle
    ? decodeHtmlEntities(rawTitle.trim())
    : (() => {
        const t = head.match(TITLE_TAG_RE)
        return t?.[1]?.trim() ? decodeHtmlEntities(t[1].trim().replace(/\s+/g, ' ')) : ''
      })()

  const rawDesc = metaMatch(head, OG_DESC_RE) || metaMatch(head, TW_DESC_RE) || metaMatch(head, META_DESC_RE)
  const description = rawDesc ? decodeHtmlEntities(rawDesc.trim()) : ''

  const images: string[] = []
  const rawImage = metaMatch(head, OG_IMAGE_RE) || metaMatch(head, TW_IMAGE_RE)
  if (rawImage?.trim()) images.push(resolveRelative(decodeHtmlEntities(rawImage.trim()), url))

  const favicons = extractFaviconCandidates(head, url)

  const rawAuthor = metaMatch(head, TW_CREATOR_RE) || metaMatch(head, OG_ARTICLE_AUTH_RE) || metaMatch(head, META_AUTHOR_RE)
  const author = rawAuthor ? decodeHtmlEntities(rawAuthor.trim()) : undefined

  return { title, description, images, favicons, author }
}

// ── htmlparser2 fallback (slow path) ─────────────────────────────────────────

function extractWithHtmlParser(head: string, url: string): ParsedHead {
  try {
    const handler = new DomHandler()
    const parser = new Parser(handler, { decodeEntities: true })
    parser.write(`<html><head>${head}</head><body></body></html>`)
    parser.end()
    const dom = handler.dom

    const metaAttr = (attr: string, value: string) => {
      const metas = findAll(el => el.type === 'tag' && el.name === 'meta'
        && (getAttributeValue(el, 'property') === value || getAttributeValue(el, 'name') === value), dom)
      return metas[0] ? (getAttributeValue(metas[0], 'content') ?? '') : ''
    }

    const title = metaAttr('property', 'og:title') || metaAttr('name', 'twitter:title')
      || (() => { const t = getElementsByTagName('title', dom); return t[0] ? textContent(t[0]).trim() : '' })()
    const description = metaAttr('property', 'og:description') || metaAttr('name', 'twitter:description') || metaAttr('name', 'description')
    const images: string[] = []
    const ogImage = metaAttr('property', 'og:image') || metaAttr('name', 'twitter:image')
    if (ogImage) images.push(resolveRelative(ogImage, url))
    const favicons = extractFaviconCandidates(head, url)
    const author = metaAttr('name', 'twitter:creator') || metaAttr('property', 'og:article:author') || metaAttr('name', 'author') || undefined

    return { title, description, images, favicons, author: author || undefined }
  } catch {
    return { title: '', description: '', images: [], favicons: [] }
  }
}

// ── Parse pipeline ────────────────────────────────────────────────────────────

/** Pure function: parse HTML head string -> metadata. Exported for tests. */
export function parseHeadHtml(html: string, url: string): ParsedHead {
  const regexResult = extractWithRegex(html, url)
  const jsonLd = extractFromJsonLd(html, url)

  const merged: ParsedHead = {
    title: regexResult.title || jsonLd.title || '',
    description: regexResult.description || jsonLd.description || '',
    images: regexResult.images.length ? regexResult.images : (jsonLd.image ? [jsonLd.image] : []),
    favicons: regexResult.favicons,
    author: regexResult.author || jsonLd.author || undefined,
  }

  if (merged.title && merged.favicons.length > 0) return merged

  const fallback = extractWithHtmlParser(html, url)
  return {
    title: merged.title || fallback.title,
    description: merged.description || fallback.description,
    images: merged.images.length ? merged.images : fallback.images,
    favicons: merged.favicons.length ? merged.favicons : fallback.favicons,
    author: merged.author || fallback.author,
  }
}

// ── Streaming fetch ────────────────────────────────────────────────────────────

async function fetchHeadOnly(url: string): Promise<{ body: string; status: number; finalUrl: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT)

  const botUA = pickUnfurlBotUA(url)
  const headers: Record<string, string> = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'identity',
    ...(botUA ? { 'User-Agent': botUA } : {}),
  }

  let response: Response
  try {
    response = await fetch(url, { signal: controller.signal, headers })
  } catch {
    clearTimeout(timer)
    return { body: '', status: 0, finalUrl: url }
  }

  const finalUrl = response.url || url
  const status = response.status

  // Stream body up to BUFFER_LIMIT or until </head>
  const reader = response.body?.getReader()
  if (!reader) { clearTimeout(timer); return { body: '', status, finalUrl } }

  const decoder = new TextDecoder()
  const chunks: string[] = []
  let totalBytes = 0
  let body = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      chunks.push(chunk)
      totalBytes += value.length
      body = chunks.join('')
      if (body.includes('</head>') || totalBytes >= BUFFER_LIMIT) {
        reader.cancel()
        break
      }
    }
  } catch { /* aborted */ } finally {
    clearTimeout(timer)
  }

  return { body, status, finalUrl }
}

// ── Public API ────────────────────────────────────────────────────────────────

async function _fetchLinkMetadata(url: string, cacheKey: string): Promise<LinkPreviewResult> {
  let fetchResult: { body: string; status: number; finalUrl: string }
  try {
    fetchResult = await fetchHeadOnly(url)
  } catch {
    return { title: FALLBACK_TITLE, description: '', images: [], favicons: [], resolvedUrl: url, httpStatus: 0 }
  }

  const parsed = parseHeadHtml(fetchResult.body, url)
  const result: LinkPreviewResult = { ...parsed, resolvedUrl: fetchResult.finalUrl, httpStatus: fetchResult.status }

  metaCache.set(cacheKey, result)
  return result
}

export async function fetchLinkMetadata(url: string): Promise<LinkPreviewResult> {
  let cacheKey = url
  try { cacheKey = normalizeUrl(url, { stripWWW: false, removeTrailingSlash: false }) } catch {}

  const cached = metaCache.get(cacheKey)
  if (cached) return cached

  const existing = inFlight.get(cacheKey)
  if (existing) return existing

  const promise = _fetchLinkMetadata(url, cacheKey)
  inFlight.set(cacheKey, promise)
  promise.finally(() => inFlight.delete(cacheKey))
  return promise
}
