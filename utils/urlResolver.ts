const SHORTENER_DOMAINS = new Set([
    'bit.ly', 't.co', 'tinyurl.com', 'ow.ly', 'rebrand.ly',
    'short.io', 'buff.ly', 'goo.gl', 'cutt.ly',
]);

const FETCH_TIMEOUT_MS = 8000;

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
    const isShortened = isShortenerDomain(url);

    const doFetch = async (method: 'HEAD' | 'GET'): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            return await fetch(url, { method, redirect: 'follow', signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
    };

    let response = await doFetch('HEAD');
    if (response.status === 405 || response.status === 501) {
        response = await doFetch('GET');
    }

    return { resolvedUrl: response.url || url, originalUrl: url, isShortened };
}
