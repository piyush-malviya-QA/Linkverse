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

function doXHR(url: string, timeoutMs: number): Promise<{ status: number; responseURL: string }> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        const timer = setTimeout(() => {
            xhr.abort();
            reject(new Error('XHR timeout'));
        }, timeoutMs);

        xhr.onreadystatechange = () => {
            if (xhr.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
                clearTimeout(timer);
                xhr.abort();
                resolve({
                    status: xhr.status,
                    responseURL: xhr.responseURL || url,
                });
            }
        };

        xhr.onerror = () => {
            clearTimeout(timer);
            resolve({ status: 0, responseURL: url });
        };

        xhr.ontimeout = () => {
            clearTimeout(timer);
            reject(new Error('XHR timeout'));
        };

        xhr.open('GET', url, true);
        const headers = getHeadersWithUserAgent();
        Object.entries(headers).forEach(([key, value]) => {
            xhr.setRequestHeader(key, value);
        });
        xhr.send();
    });
}

function xhrWithRetry(url: string): Promise<{ status: number; responseURL: string }> {
    return doXHR(url, FIRST_ATTEMPT_TIMEOUT_MS).catch(() => {
        return doXHR(url, RETRY_TIMEOUT_MS);
    });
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
    console.log('[resolveUrl] input length:', url.length);
    const isShortened = isShortenerDomain(url);
    console.log('[resolveUrl] isShortened:', isShortened);

    try {
        console.log('[resolveUrl] attempting XHR request...');
        const result = await xhrWithRetry(url);
        console.log('[resolveUrl] XHR response status:', result.status, 'responseURL:', result.responseURL);
        const evalResult = evaluateStatus(result.status);
        console.log('[resolveUrl]', result.status >= 200 && result.status < 400 ? '✓' : '✗', 'status:', evalResult.status, 'httpStatus:', evalResult.httpStatus, 'resolvedUrl:', result.responseURL);
        return {
            resolvedUrl: result.responseURL,
            originalUrl: url,
            isShortened,
            ...evalResult,
        };
    } catch (e) {
        console.warn('[resolveUrl] XHR attempt failed, error:', e);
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
        const result = await xhrWithRetry(url);
        return evaluateStatus(result.status);
    } catch {
        return { status: 'unknown', httpStatus: 0, isAuthGated: false };
    }
}
