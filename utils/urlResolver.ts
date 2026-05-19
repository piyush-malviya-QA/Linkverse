import { getHeadersWithUserAgent } from './userAgentManager';

const SHORTENER_DOMAINS = new Set([
    'bit.ly', 't.co', 'tinyurl.com', 'ow.ly', 'rebrand.ly',
    'short.io', 'buff.ly', 'goo.gl', 'cutt.ly',
    'amzn.in', 'amzn.to', 'a.co',
    'dl.flipkart.com', 'fkrt.co', 'flipkart.com',
]);

const FIRST_ATTEMPT_TIMEOUT_MS = 5000;
const RETRY_TIMEOUT_MS = 10000;

function isShortenerDomain(url: string): boolean {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        return SHORTENER_DOMAINS.has(hostname);
    } catch {
        return false;
    }
}

function getResolvedUrl(response: Response, originalUrl: string): string {
    if (response.url && response.url !== originalUrl) {
        return response.url;
    }

    const location = response.headers.get('location');
    if (location) {
        try {
            return new URL(location, originalUrl).href;
        } catch {
            // fall through to originalUrl
        }
    }

    return response.url || originalUrl;
}

function evaluateResponse(response: Response): {
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
} {
    const code = response.status;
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

async function doFetch(url: string, method: 'HEAD' | 'GET', timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, {
            method,
            redirect: 'follow',
            signal: controller.signal,
            headers: getHeadersWithUserAgent(),
        });
        return response;
    } finally {
        clearTimeout(timer);
    }
}

async function fetchWithRetry(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
    try {
        return await doFetch(url, method, FIRST_ATTEMPT_TIMEOUT_MS);
    } catch {
        return await doFetch(url, method, RETRY_TIMEOUT_MS);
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

    try {
        let response = await fetchWithRetry(url, 'HEAD');
        if (!response.ok && response.status !== 401 && response.status !== 403 && response.status !== 429) {
            response = await fetchWithRetry(url, 'GET');
        }
        const evalResult = evaluateResponse(response);
        console.log('[resolveUrl]', response.ok ? '✓' : '✗', 'status:', evalResult.status, 'httpStatus:', evalResult.httpStatus);
        return {
            resolvedUrl: getResolvedUrl(response, url),
            originalUrl: url,
            isShortened,
            ...evalResult,
        };
    } catch {
        try {
            const response = await fetchWithRetry(url, 'GET');
            const evalResult = evaluateResponse(response);
            console.log('[resolveUrl] GET fallback →', evalResult.status, 'httpStatus:', evalResult.httpStatus);
            return {
                resolvedUrl: getResolvedUrl(response, url),
                originalUrl: url,
                isShortened,
                ...evalResult,
            };
        } catch (e) {
            console.warn('[resolveUrl] all attempts failed, returning unknown:', e);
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
}

export async function checkUrlStatus(url: string): Promise<{
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
}> {
    try {
        let response = await fetchWithRetry(url, 'HEAD');
        if (!response.ok && response.status !== 401 && response.status !== 403 && response.status !== 429) {
            response = await fetchWithRetry(url, 'GET');
        }
        return evaluateResponse(response);
    } catch {
        try {
            const response = await fetchWithRetry(url, 'GET');
            return evaluateResponse(response);
        } catch {
            return { status: 'unknown', httpStatus: 0, isAuthGated: false };
        }
    }
}
