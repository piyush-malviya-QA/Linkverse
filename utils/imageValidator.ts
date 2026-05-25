import { Platform } from 'react-native';

const CDN_EXPIRY_INDICATORS = [
    'Expires',
    'Signature',
    'Key-Pair-Id',
    'token',
    'hash',
    'exp',
    'deadline',
    'st',
    'e',
    'policy',
    'oe',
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

export function isSvgUrl(url: string): boolean {
    try {
        const path = new URL(url).pathname.toLowerCase();
        return path.endsWith('.svg') || path.endsWith('.svgz');
    } catch {
        return false;
    }
}

export function getValidThumbnail(imageUrl: string | null | undefined, domain: string): string | undefined {
    if (!imageUrl || typeof imageUrl !== 'string') {
        console.log('[imageValidator] no image URL provided, skipping');
        return undefined;
    }

    console.log('[imageValidator] ▶ checking:', imageUrl);

    if (Platform.OS === 'android' && isSvgUrl(imageUrl)) {
        const proxied = proxySvgForAndroid(imageUrl, 256);
        console.log('[imageValidator] SVG on Android → proxying via weserv:', proxied);
        return proxied;
    }

    try {
        const parsed = new URL(imageUrl);

        if (isCdnDomain(parsed) && hasExpiryParams(parsed)) {
            console.log('[imageValidator] ✗ CDN image with expiry params detected, rejecting');
            return undefined;
        }

        if (hasExpiryParams(parsed)) {
            console.log('[imageValidator] ✗ image URL has expiry params, rejecting');
            return undefined;
        }

        console.log('[imageValidator] ✓ image URL looks clean, keeping');
        return imageUrl;
    } catch (e) {
        console.warn('[imageValidator] ✗ failed to parse image URL, rejecting:', e);
        return undefined;
    }
}

export function proxySvgForAndroid(svgUrl: string, size = 256): string {
    return `https://images.weserv.nl/?url=${encodeURIComponent(svgUrl)}&output=png&w=${size}&h=${size}`;
}

export function getFallbackThumbnail(domain: string): string {
    const fallback = `https://icons.duckduckgo.com/ip3/${domain}.ico`;
    console.log('[imageValidator] fallback thumbnail:', fallback);
    return fallback;
}
