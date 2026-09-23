import { browserFetch, getCoherentNavigationHeaders } from './browserFetch';
import { TTLCache } from './cache';
import { span, note } from './perf';
import { log } from './sentry';

const SHORTENER_DOMAINS = new Set([
    // Generic shorteners
    'bit.ly', 't.co', 'tinyurl.com', 'ow.ly', 'rebrand.ly',
    'short.io', 'buff.ly', 'goo.gl', 'cutt.ly',
    // Commerce shorteners
    'amzn.in', 'amzn.to', 'a.co',
    // flipkart.com is deliberately NOT here: it is Flipkart's own canonical
    // domain, not a shortener, and already gets real SSR HTML from a
    // Googlebot UA (see UNFURL_BOT_POLICIES in linkPreview.ts). It was
    // included by mistake, and every Flipkart product URL was paying a
    // serial HEAD→GET pre-resolution hop for nothing before this.
    'dl.flipkart.com', 'fkrt.co',
    // Platform shorteners — these need resolution before their canonical
    // platform's oEmbed/metadata fetcher will recognise them. youtu.be is
    // handled without a network hop at all — see LOCAL_EXPANSIONS below.
    'youtu.be',
    'vm.tiktok.com', 'vt.tiktok.com',
    'instagr.am',
    'fb.me', 'm.me',
    'redd.it',
    'pin.it',
    'wp.me',
]);

// Shorteners with a deterministic, purely-string expansion to their canonical
// URL — no network round trip needed at all, unlike the generic
// HEAD(8s)→GET→GET(10s) ladder every other shortener pays via resolveUrl().
// Each entry's `expand` returns null to fall through to that network path
// (e.g. a malformed URL with no video id) rather than expanding to something
// wrong.
interface LocalExpansion {
    hostname: string;
    expand: (url: URL) => string | null;
}

const LOCAL_EXPANSIONS: LocalExpansion[] = [
    {
        hostname: 'youtu.be',
        expand: (url) => {
            // Path is /<id> or /<id>/... (rare, e.g. an embed-style share).
            const id = url.pathname.split('/').filter(Boolean)[0];
            if (!id) return null;
            const params = new URLSearchParams(url.search);
            params.set('v', id);
            return `https://www.youtube.com/watch?${params.toString()}`;
        },
    },
];

/** Returns the canonical URL for a known deterministic shortener, or null if
 * `url` isn't one — callers fall through to the normal network resolution.
 * Exported for test/local-expansion-suite.ts; resolveUrl() is the only
 * production caller. */
export function tryLocalExpansion(url: string): string | null {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const entry = LOCAL_EXPANSIONS.find((e) => e.hostname === hostname);
    return entry ? entry.expand(parsed) : null;
}

const FIRST_ATTEMPT_TIMEOUT_MS = 8000;
const RETRY_TIMEOUT_MS = 10000;
const BODY_CHECK_MAX_BYTES = 8192;
const BODY_CHECK_MIN_LEN = 200;

// 5-minute cache — avoids re-resolving the same shortener on every edit/retry
const resolveCache = new TTLCache<{ status: number; responseURL: string }>(5 * 60 * 1000, 200);

export type LinkErrorDetail = 'connection_failed' | 'auth_gated' | 'bot_blocked' | 'rate_limited' | 'bad_request' | 'timeout';

export function isShortenerUrl(url: string): boolean {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        return SHORTENER_DOMAINS.has(hostname);
    } catch {
        return false;
    }
}

function evaluateStatus(code: number): {
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
    errorDetail?: LinkErrorDetail;
} {
    if (code === 401) {
        return { status: 'unknown', httpStatus: code, isAuthGated: true, errorDetail: 'auth_gated' };
    }
    if (code === 403) {
        return { status: 'unknown', httpStatus: code, isAuthGated: true, errorDetail: 'bot_blocked' };
    }
    if (code === 429) {
        return { status: 'unknown', httpStatus: code, isAuthGated: true, errorDetail: 'rate_limited' };
    }
    if (code === 404 || code === 410) {
        return { status: 'dead', httpStatus: code, isAuthGated: false };
    }
    if (code >= 500) {
        return { status: 'unknown', httpStatus: code, isAuthGated: false, errorDetail: 'connection_failed' };
    }
    if (code >= 200 && code < 400) {
        return { status: 'ok', httpStatus: code, isAuthGated: false };
    }
    if (code === 400) {
        return { status: 'unknown', httpStatus: code, isAuthGated: false, errorDetail: 'bad_request' };
    }
    return { status: 'unknown', httpStatus: code, isAuthGated: false };
}

function bodyLooksLikeHtml(body: string): boolean {
    if (body.length < BODY_CHECK_MIN_LEN) return false;
    return body.includes('<html') || body.includes('<!doctype') || body.includes('<!DOCTYPE');
}

async function directGet(url: string, timeoutMs: number): Promise<{ status: number; responseURL: string }> {
    // No 'identity' override — see the plan §6.1 comment in linkPreview.ts's
    // fetchHeadOnly. Cronet decompresses before these bytes reach JS, so
    // maxBytes here still bounds decompressed body bytes as intended.
    const response = await browserFetch(url, {
        method: 'GET',
        timeoutMs,
        headers: getCoherentNavigationHeaders(),
        maxBytes: 1024,
    });
    return { status: response.status, responseURL: response.finalUrl || url };
}

async function doFetch(url: string, timeoutMs: number): Promise<{ status: number; responseURL: string }> {
    const response = await browserFetch(url, {
        method: 'HEAD',
        timeoutMs,
        headers: getCoherentNavigationHeaders(),
    });

    if (response.status < 200 || response.status >= 400) {
        const getResponse = await browserFetch(url, {
            method: 'GET',
            timeoutMs,
            headers: getCoherentNavigationHeaders(),
            maxBytes: BODY_CHECK_MAX_BYTES,
        });

        // Body-content validation for non-dead 4xx — many CDNs return 403/400
        // with real HTML content. If the body looks like a page, treat as ok.
        if (getResponse.status >= 400
            && getResponse.status !== 404
            && getResponse.status !== 410
            && getResponse.status < 500) {
            if (bodyLooksLikeHtml(getResponse.body)) {
                log('[doFetch] body-content override: got', getResponse.status, 'but body is HTML → treating as 200');
                return { status: 200, responseURL: getResponse.finalUrl || url };
            }
        }

        return { status: getResponse.status, responseURL: getResponse.finalUrl || url };
    }

    return { status: response.status, responseURL: response.finalUrl || url };
}

async function fetchWithRetry(url: string): Promise<{ status: number; responseURL: string }> {
    try {
        return await doFetch(url, FIRST_ATTEMPT_TIMEOUT_MS);
    } catch {
        // Retry with GET directly — HEAD may be blocked at TLS/TCP level
        // while GET succeeds. doFetch's HEAD→GET fallback only fires when
        // HEAD returns a response (non-throw), not when it throws.
        return directGet(url, RETRY_TIMEOUT_MS);
    }
}

/** True for a timeout (native `BROWSER_FETCH_TIMEOUT`, or the Node fallback
 * adapter's AbortController firing — see utils/browserFetch.ts). False for a
 * transient failure (DNS, connection reset, native `BROWSER_FETCH_FAILED`)
 * that a retry with a fresh connection has a real chance of succeeding
 * against. Exported so linkPreview.ts's retry gate (plan §2.2) can reuse the
 * same classification instead of duplicating it. */
export function isTimeoutError(e: unknown): boolean {
    const err = e as { name?: string; message?: string; code?: string } | undefined;
    if (err?.name === 'AbortError') return true;
    if (err?.code === 'BROWSER_FETCH_TIMEOUT') return true;
    const msg = err?.message ?? '';
    return msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort');
}

function classifyFetchError(e: unknown): LinkErrorDetail {
    return isTimeoutError(e) ? 'timeout' : 'connection_failed';
}

export async function resolveUrl(url: string): Promise<{
    resolvedUrl: string;
    originalUrl: string;
    isShortened: boolean;
    httpStatus: number;
    status: 'ok' | 'dead' | 'unknown';
    isAuthGated: boolean;
    errorDetail?: LinkErrorDetail;
}> {
    log('[resolveUrl] ▶ input:', url);
    const isShortened = isShortenerUrl(url);
    log('[resolveUrl] isShortened:', isShortened);

    const localExpansion = tryLocalExpansion(url);
    if (localExpansion) {
        note('resolve.local', true);
        log('[resolveUrl] local expansion → ', localExpansion);
        // Unverified: we have not actually fetched the expanded URL, only
        // transformed the string. analyzeLink() only reads `resolvedUrl` from
        // this return value for shortener URLs (the status fields below are
        // superseded moments later by the real fetchLinkMetadata/fetchOEmbed
        // call against the expanded URL), so an optimistic 'ok' here is a
        // harmless placeholder, not a claim anything was verified.
        return {
            resolvedUrl: localExpansion,
            originalUrl: url,
            isShortened,
            httpStatus: 200,
            status: 'ok',
            isAuthGated: false,
        };
    }

    const cached = resolveCache.get(url);
    if (cached) {
        note('resolve.cache', 'hit');
        const evalResult = evaluateStatus(cached.status);
        log('[resolveUrl] cache hit → status:', evalResult.status, 'httpStatus:', evalResult.httpStatus);
        return { resolvedUrl: cached.responseURL, originalUrl: url, isShortened, ...evalResult };
    }

    try {
        log('[resolveUrl] attempting fetch...');
        note('resolve.cache', 'miss');
        const result = await span('resolve.fetch', () => fetchWithRetry(url));
        log('[resolveUrl] status:', result.status, 'resolvedUrl:', result.responseURL);
        resolveCache.set(url, result);
        const evalResult = evaluateStatus(result.status);
        log('[resolveUrl]', evalResult.status === 'ok' ? '✓' : '✗', 'status:', evalResult.status);
        return {
            resolvedUrl: result.responseURL,
            originalUrl: url,
            isShortened,
            ...evalResult,
        };
    } catch (e) {
        console.warn('[resolveUrl] fetch failed:', e);
        const errorDetail = classifyFetchError(e);
        return {
            resolvedUrl: url,
            originalUrl: url,
            isShortened,
            httpStatus: 0,
            status: 'unknown',
            isAuthGated: false,
            errorDetail,
        };
    }
}

export async function checkUrlStatus(url: string): Promise<{
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
    errorDetail?: LinkErrorDetail;
}> {
    try {
        const result = await fetchWithRetry(url);
        return evaluateStatus(result.status);
    } catch (e) {
        return {
            status: 'unknown',
            httpStatus: 0,
            isAuthGated: false,
            errorDetail: classifyFetchError(e),
        };
    }
}
