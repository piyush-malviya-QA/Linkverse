import { log } from './logger';
import { assertSafeUrl } from './urlSafety';

// Only signed-URL params that actually carry expiry semantics. Generic params
// like `e`, `st`, `hash`, `oe`, `token`, `policy` are too broad — fbcdn/Instagram
// use `hash`/`oe` as content-address tokens (not expiries), and `e`/`st` appear
// on many non-CDN URLs. False positives here drop valid og:image URLs.
const CDN_EXPIRY_INDICATORS = [
    'Expires',
    'Signature',
    'Key-Pair-Id',
    'exp',
    'deadline',
];

const CDN_DOMAINS = [
    'cloudfront.net',
    'imgix.net',
    'fastly.net',
    'cloudinary.com',
    'akamai.net',
    'akamaized.net',
    'edgekey.net',
    'edgesuite.net',
    'fbcdn.net',
];

function hasExpiryParams(url: URL): boolean {
    const params = url.searchParams;

    for (const indicator of CDN_EXPIRY_INDICATORS) {
        if (params.has(indicator)) {
            return true;
        }
    }

    const expValue = params.get('exp') || params.get('e') || params.get('Expires') || params.get('deadline');
    if (expValue) {
        const timestamp = parseInt(expValue, 10);
        if (!isNaN(timestamp)) {
            const expiryMs = timestamp < 1e12 ? timestamp * 1000 : timestamp;
            if (expiryMs < Date.now()) {
                return true;
            }
        }
    }

    return false;
}

function isCdnDomain(url: URL): boolean {
    const hostname = url.hostname.toLowerCase();
    return CDN_DOMAINS.some(domain => hostname === domain || hostname.endsWith('.' + domain));
}

export function getValidThumbnail(imageUrl: string | null | undefined, domain: string): string | undefined {
    if (!imageUrl || typeof imageUrl !== 'string') {
        log('[imageValidator] no image URL provided, skipping');
        return undefined;
    }

    log('[imageValidator] ▶ checking:', imageUrl);

    try {
        const parsed = new URL(imageUrl);

        if (!assertSafeUrl(imageUrl).ok) {
            log('[imageValidator] ✗ image URL failed SSRF check, rejecting');
            return undefined;
        }

        // Only reject when the URL is on a known CDN AND has signed-URL expiry
        // params. Non-CDN URLs with similar params (`token`, `hash`, etc.) are
        // overwhelmingly content-addressing tokens, not expiries.
        if (isCdnDomain(parsed) && hasExpiryParams(parsed)) {
            log('[imageValidator] ✗ CDN image with expiry params detected, rejecting');
            return undefined;
        }

        log('[imageValidator] ✓ image URL looks clean, keeping');
        return imageUrl;
    } catch (e) {
        console.warn('[imageValidator] ✗ failed to parse image URL, rejecting:', e);
        return undefined;
    }
}

// Google's s2 favicon service is more reliable than DuckDuckGo and supports a
// sized variant. DDG returns ~16x16 ICOs and 404s intermittently for major
// domains (youtube.com, threads.net). Callers can layer a DDG fallback via
// <Image onError> if needed.
export function getFallbackThumbnail(domain: string): string {
    const fallback = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
    log('[imageValidator] fallback favicon:', fallback);
    return fallback;
}
