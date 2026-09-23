import normalizeUrl from 'normalize-url';
import { log } from './sentry';

const TRACKING_PARAMS = new Set([
    // UTM parameters
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
    'utm_adgroup',

    // Google Ads
    'gclid',
    'gbraid',
    'wbraid',
    'gad_source',
    'gad_campaignid',

    // Facebook / Meta
    'fbclid',
    'fb_action_ids',
    'fb_action_types',
    'fb_source',
    'fb_ref',

    // Twitter / X
    'twclid',
    'twitter_ref',

    // LinkedIn
    'li_fat_id',
    'src',

    // TikTok
    'ttclid',

    // Pinterest
    'pin_id',

    // Other common tracking
    'matchtype',
    'device',
    'network',
    'placement',
    'creative',
    'keyword',
    'ref',
    'referrer',
    'igsh',
    'share_id',
    'si',

    // Flipkart
    'lid',
    'hl_lid',
    'fm',
    '_refId',
    '_appId',
]);

export function cleanUrl(url: string, options?: { preserveScheme?: boolean }): string {
    log('[cleanUrl] ▶ input:', url);

    try {
        const upgraded = options?.preserveScheme
            ? url
            : (/^http:\/\//i.test(url) ? 'https://' + url.slice(7) : url);
        const parsed = new URL(upgraded);

        if (parsed.search) {
            const params = parsed.searchParams;
            const keysToRemove: string[] = [];

            params.forEach((_value, key) => {
                if (TRACKING_PARAMS.has(key.toLowerCase())) {
                    keysToRemove.push(key);
                }
            });

            keysToRemove.forEach(key => params.delete(key));

            const cleaned = normalizeUrl(parsed.toString(), {
                stripWWW: false,
                removeTrailingSlash: false,
                sortQueryParameters: false,
            });
            const removedCount = keysToRemove.length;
            log('[cleanUrl] ◀ removed', removedCount, 'tracking params →', cleaned);
            return cleaned;
        }

        const normalized = normalizeUrl(upgraded, {
            stripWWW: false,
            removeTrailingSlash: false,
            sortQueryParameters: false,
        });
        log('[cleanUrl] ◀ normalized →', normalized);
        return normalized;
    } catch (e) {
        console.warn('[cleanUrl] ✗ failed to parse URL, returning original:', e);
        return url;
    }
}

/**
 * A second, stricter normalization used ONLY for cache lookups and duplicate
 * detection — never for the stored/opened URL. cleanUrl() above deliberately
 * keeps `www.` and trailing slashes so the link a user opens is exactly the
 * link they saved; that means `example.com/a`, `www.example.com/a`,
 * `example.com/a/` and `?b=1&a=2` vs `?a=2&b=1` are, today, four distinct
 * cache keys / four distinct rows for what is really one page. This
 * function strips www, drops the trailing slash, sorts query params,
 * lowercases the host, and drops the fragment, so all four collapse to one
 * key. Plan §7.2 will consume this for a real `url_key` duplicate-detection
 * column; for now it backs the metadata/oEmbed cache key (§4.4/§3.3).
 */
export function canonicalUrlKey(url: string): string {
    try {
        const upgraded = /^http:\/\//i.test(url) ? 'https://' + url.slice(7) : url;
        return normalizeUrl(upgraded, {
            stripWWW: true,
            removeTrailingSlash: true,
            sortQueryParameters: true,
            stripHash: true,
        });
    } catch (e) {
        console.warn('[canonicalUrlKey] ✗ failed to parse URL, returning original:', e);
        return url;
    }
}
