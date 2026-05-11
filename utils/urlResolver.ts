import { getHeadersWithUserAgent } from './userAgentManager';

const SHORTENER_DOMAINS = new Set([
    'bit.ly', 't.co', 'tinyurl.com', 'ow.ly', 'rebrand.ly',
    'short.io', 'buff.ly', 'goo.gl', 'cutt.ly',
    'amzn.in', 'amzn.to', 'a.co',
    'dl.flipkart.com', 'fkrt.co', 'flipkart.com',
]);

const FETCH_TIMEOUT_MS = 15000;

function isShortenerDomain(url: string): boolean {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        return SHORTENER_DOMAINS.has(hostname);
    } catch {
        return false;
    }
}

export async function resolveUrl(url: string): Promise<{
    resolvedUrl: string;
    originalUrl: string;
    isShortened: boolean;
}> {
    console.log('[resolveUrl] ▶ input:', url);
    const isShortened = isShortenerDomain(url);

    const doFetch = async (method: 'HEAD' | 'GET'): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            console.log('[resolveUrl] fetching', method, url);
            const response = await fetch(url, {
                method,
                redirect: 'follow',
                signal: controller.signal,
                headers: getHeadersWithUserAgent(),
            });
            console.log('[resolveUrl]', method, 'response status:', response.status, 'ok:', response.ok);
            return response;
        } finally {
            clearTimeout(timer);
        }
    };

    try {
        let response = await doFetch('HEAD');
        if (!response.ok) {
            response = await doFetch('GET');
        }

        const result = { resolvedUrl: response.url || url, originalUrl: url, isShortened };
        console.log('[resolveUrl] returned:', JSON.stringify(result));
        return result;
    } catch {
        // HEAD threw (timeout / network error) — try GET before giving up
        console.warn('[resolveUrl] HEAD failed, trying GET fallback');
        try {
            const response = await doFetch('GET');
            const result = { resolvedUrl: response.url || url, originalUrl: url, isShortened };
            console.log('[resolveUrl] returned (GET fallback):', JSON.stringify(result));
            return result;
        } catch (e) {
            console.warn('[resolveUrl] GET also failed, using original URL:', e);
            const result = { resolvedUrl: url, originalUrl: url, isShortened };
            console.log('[resolveUrl] returned:', JSON.stringify(result));
            return result;
        }
    }
}
