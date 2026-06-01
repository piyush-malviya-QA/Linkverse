import { TTLCache } from './cache';
import { fetchWithTimeout } from './fetchUtils';
import { matchesDomain } from './urlUtils';
import { PLATFORMS } from './platformRegistry';

export interface OEmbedResult {
    title: string;
    thumbnail: string | null;
    author: string | null;
    description: string | null;
    provider: string;
}

// 1h TTL, max 300 entries
const cache = new TTLCache<OEmbedResult>(3_600_000, 300);
const inFlight = new Map<string, Promise<OEmbedResult | null>>();

async function _fetchOEmbed(url: string, platform: NonNullable<ReturnType<typeof PLATFORMS.find>>): Promise<OEmbedResult | null> {
    const endpointUrl = platform.oEmbedEndpoint!(url);
    try {
        const response = await fetchWithTimeout(endpointUrl, 15000);
        if (!response.ok) return null;

        const data = await response.json() as Record<string, unknown>;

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
            console.log('[fetchOEmbed] returned: null (empty shell from', platform.name, ')');
            return null;
        }

        cache.set(url, result);
        console.log('[fetchOEmbed] returned:', JSON.stringify(result));
        return result;
    } catch (e) {
        console.log('[fetchOEmbed] returned: null (error:', e, ')');
        return null;
    }
}

export function fetchOEmbed(url: string): Promise<OEmbedResult | null> {
    const cached = cache.get(url);
    if (cached) {
        console.log('[fetchOEmbed] returned (cached):', JSON.stringify(cached));
        return Promise.resolve(cached);
    }

    const existing = inFlight.get(url);
    if (existing) return existing;

    const platform = PLATFORMS.find(p => p.oEmbedEndpoint && matchesDomain(url, p.domains));
    if (!platform?.oEmbedEndpoint) {
        console.log('[fetchOEmbed] returned: null (no oEmbed provider for', url, ')');
        return Promise.resolve(null);
    }

    const promise = _fetchOEmbed(url, platform);
    inFlight.set(url, promise);
    promise.finally(() => inFlight.delete(url));
    return promise;
}
