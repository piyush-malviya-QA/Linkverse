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
