export interface OEmbedResult {
    title: string;
    thumbnail: string | null;
    author: string | null;
    provider: string;
}

interface Provider {
    name: string;
    domains: string[];
    endpoint: (url: string) => string;
}

const PROVIDERS: Provider[] = [
    {
        name: 'YouTube',
        domains: ['youtube.com', 'youtu.be'],
        endpoint: (url) => `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Vimeo',
        domains: ['vimeo.com'],
        endpoint: (url) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'SoundCloud',
        domains: ['soundcloud.com'],
        endpoint: (url) => `https://soundcloud.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'TikTok',
        domains: ['tiktok.com', 'vm.tiktok.com'],
        endpoint: (url) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'Flickr',
        domains: ['flickr.com', 'flic.kr'],
        endpoint: (url) => `https://www.flickr.com/services/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Dailymotion',
        domains: ['dailymotion.com', 'dai.ly'],
        endpoint: (url) => `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Kickstarter',
        domains: ['kickstarter.com'],
        endpoint: (url) => `https://www.kickstarter.com/services/oembed?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'CodePen',
        domains: ['codepen.io'],
        endpoint: (url) => `https://codepen.io/api/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Spotify',
        domains: ['open.spotify.com', 'spotify.com'],
        endpoint: (url) => `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'SlideShare',
        domains: ['slideshare.net'],
        endpoint: (url) => `https://www.slideshare.net/api/oembed/2?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Twitter',
        domains: ['twitter.com', 'x.com'],
        endpoint: (url) => `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'Twitch',
        domains: ['twitch.tv'],
        endpoint: (url) => `https://www.twitch.tv/services/oembed?url=${encodeURIComponent(url)}`,
    },
    {
        name: 'Wistia',
        domains: ['wistia.com', 'wi.st'],
        endpoint: (url) => `https://fast.wistia.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'WordPress.com',
        domains: ['wordpress.com'],
        endpoint: (url) => `https://public-api.wordpress.com/oembed/?url=${encodeURIComponent(url)}&format=json`,
    },
    {
        name: 'Issuu',
        domains: ['issuu.com'],
        endpoint: (url) => `https://issuu.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    },
];

const cache = new Map<string, OEmbedResult>();

function findProvider(url: string): Provider | null {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        const provider = PROVIDERS.find(p => p.domains.some(d => hostname === d || hostname.endsWith('.' + d))) ?? null;
        console.log('[findProvider] hostname:', hostname, '→ provider:', provider?.name ?? 'none');
        return provider;
    } catch (e) {
        console.warn('[findProvider] ✗ failed to parse URL:', e);
        return null;
    }
}

export async function fetchOEmbed(url: string): Promise<OEmbedResult | null> {
    if (cache.has(url)) {
        const cached = cache.get(url)!;
        console.log('[fetchOEmbed] returned (cached):', JSON.stringify(cached));
        return cached;
    }

    const provider = findProvider(url);
    if (!provider) {
        console.log('[fetchOEmbed] returned: null (no provider matched for', url, ')');
        return null;
    }

    const endpointUrl = provider.endpoint(url);

    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        let response: Response;
        try {
            response = await fetch(endpointUrl, { signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }

        if (!response.ok) return null;

        const data = await response.json() as Record<string, unknown>;

        const result: OEmbedResult = {
            title: typeof data.title === 'string' ? data.title : '',
            thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null,
            author: typeof data.author_name === 'string' ? data.author_name : null,
            provider: provider.name,
        };

        cache.set(url, result);
        console.log('[fetchOEmbed] returned:', JSON.stringify(result));
        return result;
    } catch (e) {
        console.log('[fetchOEmbed] returned: null (error:', e, ')');
        return null;
    }
}
