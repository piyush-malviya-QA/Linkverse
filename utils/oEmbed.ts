import { PersistentTTLCache, metadataCacheKey } from './cache';
import { fetchWithTimeout } from './fetchUtils';
import { matchesDomain } from './urlUtils';
import { span, note, recordRequest } from './perf';
import { PLATFORMS } from './platformRegistry';
import { log } from './sentry';

export interface OEmbedResult {
    title: string;
    thumbnail: string | null;
    author: string | null;
    description: string | null;
    provider: string;
}

// 1h memory TTL, max 300 entries, +24h disk layer. Keyed with the same
// metadataCacheKey() linkPreview.ts uses (plan §3.3) — previously this cache
// keyed on the raw URL while linkPreview keyed on a normalized form, so the
// two never shared a cache entry for what was really the same URL.
const cache = new PersistentTTLCache<OEmbedResult>(3_600_000, 300, 'oembed');
const inFlight = new Map<string, Promise<OEmbedResult | null>>();

async function _fetchOEmbed(url: string, cacheKey: string, platform: NonNullable<ReturnType<typeof PLATFORMS.find>>): Promise<OEmbedResult | null> {
    const endpointUrl = platform.oEmbedEndpoint!(url);
    note('oEmbed.provider', platform.name);
    try {
        const raw = await span('oEmbed.fetch', async () => {
            // 8s, not 15s: analyzeLink() now races this against the HTML fetch
            // (10s) and stops waiting on whichever is slower after a short
            // grace window once the other has a usable result (plan §2.1) — an
            // 8s ceiling here means oEmbed can never be the single largest
            // contributor to that wait on its own.
            const response = await fetchWithTimeout(endpointUrl, 8000);
            if (!response.ok) {
                // Pre-existing behaviour: a non-2xx here was silently treated as
                // "no oEmbed" with zero observability - indistinguishable from a
                // provider that legitimately has nothing for this URL. Recording
                // the status is what let the harness catch Vimeo returning
                // non-ok for a real video instead of the log staying empty.
                note('oEmbed.httpStatus', response.status);
                return null;
            }
            const text = await response.text();
            recordRequest(text.length);
            return text;
        });
        if (raw === null) {
            log('[fetchOEmbed] returned: null (non-ok response from', platform.name, ')');
            return null;
        }

        const data = JSON.parse(raw) as Record<string, unknown>;

        const result: OEmbedResult = {
            title: typeof data.title === 'string' ? data.title : '',
            thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null,
            author: typeof data.author_name === 'string' ? data.author_name : null,
            // Most providers (YouTube, Twitter, TikTok, Spotify) omit this; a
            // few (Vimeo, SoundCloud) include the real per-item description.
            description: typeof data.description === 'string' ? data.description : null,
            provider: platform.name,
        };

        // Instagram's instagram_oembed endpoint returns HTTP 200 with every
        // field empty when called without a Facebook Graph access_token.
        // Treat that — and any other empty shell — as "no oEmbed" so
        // downstream callers fall back to HTML metadata instead of pinning
        // the empty result.
        if (!result.title && !result.thumbnail && !result.author) {
            log('[fetchOEmbed] returned: null (empty shell from', platform.name, ')');
            return null;
        }

        await cache.setAsync(cacheKey, result);
        log('[fetchOEmbed] returned:', JSON.stringify(result));
        return result;
    } catch (e) {
        log('[fetchOEmbed] returned: null (error:', e, ')');
        return null;
    }
}

export async function fetchOEmbed(url: string, opts: { bypassCache?: boolean } = {}): Promise<OEmbedResult | null> {
    const cacheKey = metadataCacheKey(url);

    // bypassCache: see FetchMetadataOptions in linkPreview.ts.
    const cached = opts.bypassCache ? undefined : await cache.getAsync(cacheKey);
    if (cached) {
        log('[fetchOEmbed] returned (cached):', JSON.stringify(cached));
        return cached;
    }

    const existing = inFlight.get(cacheKey);
    if (existing) return existing;

    const platform = PLATFORMS.find(p => p.oEmbedEndpoint && matchesDomain(url, p.domains));
    if (!platform?.oEmbedEndpoint) {
        log('[fetchOEmbed] returned: null (no oEmbed provider for', url, ')');
        return Promise.resolve(null);
    }

    const promise = _fetchOEmbed(url, cacheKey, platform);
    inFlight.set(cacheKey, promise);
    promise.finally(() => inFlight.delete(cacheKey));
    return promise;
}
