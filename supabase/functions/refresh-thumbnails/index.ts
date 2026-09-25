// Edge Function: refresh-thumbnails   (SHIPPED DISABLED)
//
// Copies Pro users' signed preview images (Instagram/Facebook fbcdn, CloudFront
// `Expires`, ...) into the private `thumbnails` bucket, so a permanent copy
// exists after the CDN signature expires. When the stored image has already
// expired it re-scrapes the page's og:image first. Results go to
// public.link_thumbnails; public.links is never written (see the migration
// 20260926000000_link_thumbnails.sql for why, and for how to enable this).
//
// Modes (POST JSON):
//   { "mode": "cron" }                   Authorization: Bearer <REFRESH_THUMBNAILS_CRON_SECRET>
//     Batch run over thumbnail_refresh_candidates(), from pg_cron.
//   { "mode": "link", "link_id": "..." } Authorization: Bearer <user JWT>
//     Re-host one of the caller's own links now.
//
// Secrets: THUMBNAILS_ENABLED ("true" to run; anything else → 204 no-op),
//          REFRESH_THUMBNAILS_CRON_SECRET.
// Deploy:  supabase functions deploy refresh-thumbnails
// verify_jwt is off (config.toml) because cron mode authenticates with the
// shared secret, not a JWT; link mode verifies the user's JWT itself.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

const BUCKET = 'thumbnails'
const FACEBOOK_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const MAX_HTML_BYTES = 512 * 1024
const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // matches the bucket's file_size_limit
const FETCH_TIMEOUT_MS = 10_000
const RUN_DEADLINE_MS = 120_000
const CONCURRENCY = 4
const BATCH_LIMIT = 100
// A source URL expiring sooner than this is treated as already expired: it
// may lapse mid-download, and re-scraping gives a longer-lived one.
const EXPIRY_MARGIN_MS = 10 * 60 * 1000

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

interface Candidate {
  user_id: string
  link_id: string
  url: string | null
  image: string | null
  image_expires_at: string | null
}

type Outcome = 'ok' | 'failed'

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// ── expiry (mirror of the clients' imageExpiry.ts) ──────────────────────────

function getImageExpiry(url: string): number | null {
  let parsed: URL
  try { parsed = new URL(url) } catch { return null }
  const host = parsed.hostname.toLowerCase()
  const p = parsed.searchParams
  if (/(^|\.)(fbcdn\.net|cdninstagram\.com)$/.test(host)) {
    const oe = p.get('oe')
    return oe && /^[0-9a-f]+$/i.test(oe) ? parseInt(oe, 16) * 1000 : null
  }
  const expires = p.get('Expires')
  if (!expires || !/^\d+$/.test(expires)) return null
  const n = parseInt(expires, 10)
  return n < 1e12 ? n * 1000 : n
}

// ── SSRF-safe fetch ─────────────────────────────────────────────────────────
// Page and image URLs are user-supplied, so every hop (including redirects)
// must resolve to a public address.

function isPrivateIp(ip: string): boolean {
  if (ip.includes(':')) {
    const v6 = ip.toLowerCase()
    if (v6 === '::1' || v6 === '::') return true
    if (v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80')) return true
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return mapped ? isPrivateIp(mapped[1]) : false
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`blocked scheme ${url.protocol}`)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error(`blocked host ${host}`)
  if (/^[\d.]+$/.test(host) || host.includes(':')) {
    if (isPrivateIp(host)) throw new Error(`blocked address ${host}`)
    return url
  }
  const addrs = [
    ...await Deno.resolveDns(host, 'A').catch(() => [] as string[]),
    ...await Deno.resolveDns(host, 'AAAA').catch(() => [] as string[]),
  ]
  if (addrs.length === 0) throw new Error(`unresolvable host ${host}`)
  if (addrs.some(isPrivateIp)) throw new Error(`blocked address for ${host}`)
  return url
}

async function safeFetch(raw: string, userAgent: string): Promise<Response> {
  let current = raw
  for (let hop = 0; hop < 5; hop++) {
    const url = await assertPublicUrl(current)
    const resp = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': userAgent, Accept: '*/*' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    const location = resp.headers.get('location')
    if (resp.status >= 300 && resp.status < 400 && location) {
      await resp.body?.cancel()
      current = new URL(location, url).toString()
      continue
    }
    return resp
  }
  throw new Error('too many redirects')
}

async function readCapped(resp: Response, cap: number): Promise<Uint8Array> {
  const reader = resp.body?.getReader()
  if (!reader) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > cap) {
      await reader.cancel()
      throw new Error(`body over ${cap} bytes`)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) { out.set(c, offset); offset += c.length }
  return out
}

// ── scrape ──────────────────────────────────────────────────────────────────

function decodeEntities(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x2F;/gi, '/')
}

/** First og:image / twitter:image in the page's <head>. */
function extractOgImage(html: string, pageUrl: string): string | null {
  const end = html.search(/<\/head>/i)
  const head = end >= 0 ? html.slice(0, end) : html
  for (const key of ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    const esc = key.replace(/[.:]/g, '\\$&')
    const re = new RegExp(
      `<meta[^>]+(?:property|name)=["']${esc}["'][^>]*content=["']([^"']+)["']` +
      `|<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${esc}["']`,
      'i',
    )
    const m = head.match(re)
    const value = m?.[1] ?? m?.[2]
    if (value) {
      try { return new URL(decodeEntities(value.trim()), pageUrl).toString() } catch { /* try next */ }
    }
  }
  return null
}

async function scrapeImage(pageUrl: string): Promise<string | null> {
  for (const ua of [FACEBOOK_UA, BROWSER_UA]) {
    try {
      const resp = await safeFetch(pageUrl, ua)
      if (!resp.ok) { await resp.body?.cancel(); continue }
      const html = new TextDecoder().decode(await readCapped(resp, MAX_HTML_BYTES).catch(() => new Uint8Array()))
      const image = extractOgImage(html, resp.url || pageUrl)
      if (image) return image
    } catch { /* next UA */ }
  }
  return null
}

// ── per link ────────────────────────────────────────────────────────────────

async function rehost(admin: SupabaseClient, c: Candidate): Promise<Outcome> {
  const record = (fields: Record<string, unknown>) =>
    admin.from('link_thumbnails').upsert({
      user_id: c.user_id,
      link_id: c.link_id,
      refreshed_at: new Date().toISOString(),
      ...fields,
    })

  try {
    let source = c.image
    const expiry = source ? getImageExpiry(source) : null
    if (!source || (expiry !== null && expiry - Date.now() < EXPIRY_MARGIN_MS)) {
      source = c.url ? await scrapeImage(c.url) : null
    }
    if (!source) throw new Error('no usable image')

    const resp = await safeFetch(source, FACEBOOK_UA)
    if (!resp.ok) {
      await resp.body?.cancel()
      throw new Error(`image HTTP ${resp.status}`)
    }
    const type = (resp.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    const ext = EXT_BY_TYPE[type]
    if (!ext) {
      await resp.body?.cancel()
      throw new Error(`not an allowed image type: ${type || 'none'}`)
    }
    const bytes = await readCapped(resp, MAX_IMAGE_BYTES)

    // Resizing is left out on purpose: no image codec ships with the edge
    // runtime, and previews are already CDN-sized (typically < 300KB).
    const path = `${c.user_id}/${c.link_id}.${ext}`
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, bytes, {
      contentType: type,
      upsert: true,
      cacheControl: '604800',
    })
    if (uploadError) throw new Error(`upload: ${uploadError.message}`)

    // Drop a copy left under a different extension by an earlier run.
    const stale = Object.values(EXT_BY_TYPE)
      .filter((e) => e !== ext)
      .map((e) => `${c.user_id}/${c.link_id}.${e}`)
    await admin.storage.from(BUCKET).remove(stale).catch(() => {})

    const sourceExpiry = getImageExpiry(source)
    await record({
      source_url: source,
      storage_path: path,
      expires_at: sourceExpiry ? new Date(sourceExpiry).toISOString() : null,
      status: 'ok',
      error: null,
    })
    return 'ok'
  } catch (e) {
    await record({ source_url: c.image, status: 'failed', error: String(e).slice(0, 500) })
    return 'failed'
  }
}

async function runBatch(admin: SupabaseClient, candidates: Candidate[]) {
  const startedAt = Date.now()
  const counts = { ok: 0, failed: 0, skipped: 0 }
  let next = 0
  const worker = async () => {
    while (next < candidates.length) {
      if (Date.now() - startedAt > RUN_DEADLINE_MS) {
        counts.skipped = candidates.length - next
        next = candidates.length
        return
      }
      counts[await rehost(admin, candidates[next++])]++
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return counts
}

// ── entry ───────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (Deno.env.get('THUMBNAILS_ENABLED') !== 'true') return new Response(null, { status: 204 })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  try {
    const body = await req.json().catch(() => ({})) as { mode?: string; link_id?: string }
    const authHeader = req.headers.get('Authorization') ?? ''
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    if (body.mode === 'cron') {
      const secret = Deno.env.get('REFRESH_THUMBNAILS_CRON_SECRET')
      if (!secret || authHeader !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401)
      const { data, error } = await admin.rpc('thumbnail_refresh_candidates', { lim: BATCH_LIMIT })
      if (error) throw error
      const candidates = (data ?? []) as Candidate[]
      return json({ candidates: candidates.length, ...(await runBatch(admin, candidates)) }, 200)
    }

    if (body.mode === 'link') {
      if (!body.link_id) return json({ error: 'link_id required' }, 400)
      const jwt = authHeader.replace(/^Bearer\s+/i, '')
      const { data: { user }, error: authError } = await admin.auth.getUser(jwt)
      if (authError || !user) return json({ error: 'unauthorized' }, 401)
      // The candidates query also enforces Pro and "has a signed image".
      const { data, error } = await admin.rpc('thumbnail_refresh_candidates', {
        lim: 1, p_user: user.id, p_link: body.link_id,
      })
      if (error) throw error
      const candidate = (data ?? [])[0] as Candidate | undefined
      if (!candidate) return json({ status: 'skipped' }, 200)
      return json({ status: await rehost(admin, candidate) }, 200)
    }

    return json({ error: 'unknown mode' }, 400)
  } catch (e) {
    console.error('[refresh-thumbnails]', e)
    return json({ error: String(e) }, 500)
  }
})
