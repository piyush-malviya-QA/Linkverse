import { getHeadersWithUserAgent } from './userAgentManager';
import { fetchWithTimeout } from './fetchUtils';
import { TTLCache } from './cache';
import { getDomain } from './urlUtils';

const SHORTENER_DOMAINS = new Set([
    'bit.ly', 't.co', 'tinyurl.com', 'ow.ly', 'rebrand.ly',
    'short.io', 'buff.ly', 'goo.gl', 'cutt.ly',
    'amzn.in', 'amzn.to', 'a.co',
    'dl.flipkart.com', 'fkrt.co', 'flipkart.com',
]);

const FIRST_ATTEMPT_TIMEOUT_MS = 5000;
const RETRY_TIMEOUT_MS = 10000;

// 5-minute cache — avoids re-resolving the same shortener on every edit/retry
const resolveCache = new TTLCache<{ status: number; responseURL: string }>(5 * 60 * 1000, 200);

export type LinkErrorDetail = 'connection_failed' | 'auth_gated' | 'bot_blocked' | 'rate_limited' | 'bad_request';

export function isShortenerDomain(url: string): boolean {
    const hostname = getDomain(url);
    return hostname ? SHORTENER_DOMAINS.has(hostname) : false;
}

function evaluateStatus(code: number): {
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
} {
    if (code === 401 || code === 403 || code === 429) {
        return { status: 'unknown', httpStatus: code, isAuthGated: true };
    }
    if (code === 404 || code === 410 || code >= 500) {
        return { status: 'dead', httpStatus: code, isAuthGated: false };
    }
    if (code >= 200 && code < 400) {
        return { status: 'ok', httpStatus: code, isAuthGated: false };
    }
    return { status: 'unknown', httpStatus: code, isAuthGated: false };
}

async function doFetch(url: string, timeoutMs: number): Promise<{ status: number; responseURL: string }> {
    const response = await fetchWithTimeout(url, timeoutMs, {
        method: 'HEAD',
        redirect: 'follow',
        headers: getHeadersWithUserAgent(),
    });

    // Some sites (e.g. Facebook) block HEAD with 403 but serve the page fine via GET.
    // Retry with GET so we get the real status and the correct resolved URL.
    if (response.status !== 200) {
        const getResponse = await fetchWithTimeout(url, timeoutMs, {
            method: 'GET',
            redirect: 'follow',
            headers: { ...getHeadersWithUserAgent(), 'Accept-Encoding': 'identity' },
        });
        return { status: getResponse.status, responseURL: getResponse.url || url };
    }

    return { status: response.status, responseURL: response.url || url };
}

async function fetchWithRetry(url: string): Promise<{ status: number; responseURL: string }> {
    try {
        return await doFetch(url, FIRST_ATTEMPT_TIMEOUT_MS);
    } catch {
        return doFetch(url, RETRY_TIMEOUT_MS);
    }
}

export async function resolveUrl(url: string): Promise<{
    resolvedUrl: string;
    originalUrl: string;
    isShortened: boolean;
    httpStatus: number;
    status: 'ok' | 'dead' | 'unknown';
    isAuthGated: boolean;
}> {
    console.log('[resolveUrl] ▶ input:', url);
    const isShortened = isShortenerDomain(url);
    console.log('[resolveUrl] isShortened:', isShortened);

    const cached = resolveCache.get(url);
    if (cached) {
        console.log('[resolveUrl] cache hit');
        const evalResult = evaluateStatus(cached.status);
        return { resolvedUrl: cached.responseURL, originalUrl: url, isShortened, ...evalResult };
    }

    try {
        console.log('[resolveUrl] attempting fetch...');
        const result = await fetchWithRetry(url);
        console.log('[resolveUrl] status:', result.status, 'resolvedUrl:', result.responseURL);
        resolveCache.set(url, result);
        const evalResult = evaluateStatus(result.status);
        console.log('[resolveUrl]', evalResult.status === 'ok' ? '✓' : '✗', 'status:', evalResult.status);
        return {
            resolvedUrl: result.responseURL,
            originalUrl: url,
            isShortened,
            ...evalResult,
        };
    } catch (e) {
        console.warn('[resolveUrl] fetch failed:', e);
        return {
            resolvedUrl: url,
            originalUrl: url,
            isShortened,
            httpStatus: 0,
            status: 'unknown',
            isAuthGated: false,
        };
    }
}

export async function checkUrlStatus(url: string): Promise<{
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
}> {
    try {
        const result = await fetchWithRetry(url);
        return evaluateStatus(result.status);
    } catch {
        return { status: 'unknown', httpStatus: 0, isAuthGated: false };
    }
}
