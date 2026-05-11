const PLATFORMS: { domains: string[]; name: string; icon: string }[] = [
    { domains: ['youtube.com', 'youtu.be'],           name: 'YouTube',        icon: 'youtube' },
    { domains: ['github.com'],                         name: 'GitHub',         icon: 'github' },
    { domains: ['twitter.com', 'x.com'],               name: 'Twitter',        icon: 'twitter' },
    { domains: ['reddit.com'],                         name: 'Reddit',         icon: 'reddit' },
    { domains: ['linkedin.com'],                       name: 'LinkedIn',       icon: 'linkedin' },
    { domains: ['facebook.com', 'fb.com'],             name: 'Facebook',       icon: 'facebook' },
    { domains: ['instagram.com'],                      name: 'Instagram',      icon: 'instagram' },
    { domains: ['open.spotify.com', 'spotify.com'],    name: 'Spotify',        icon: 'spotify' },
    { domains: ['tiktok.com', 'vm.tiktok.com'],        name: 'TikTok',         icon: 'music-note' },
    { domains: ['medium.com'],                         name: 'Medium',         icon: 'medium' },
    { domains: ['stackoverflow.com'],                  name: 'Stack Overflow', icon: 'stack-overflow' },
    { domains: ['wikipedia.org'],                      name: 'Wikipedia',      icon: 'wikipedia' },
    { domains: ['amazon.com', 'amazon.co.uk', 'amazon.ca', 'amazon.de', 'amazon.fr', 'amazon.in', 'amazon.co.jp', 'amzn.to'],
                                                       name: 'Amazon',         icon: 'amazon' },
    { domains: ['google.com'],                         name: 'Google',         icon: 'google' },
    { domains: ['twitch.tv'],                          name: 'Twitch',         icon: 'twitch' },
    { domains: ['discord.com', 'discord.gg'],          name: 'Discord',        icon: 'discord' },
    { domains: ['slack.com'],                          name: 'Slack',          icon: 'slack' },
    { domains: ['vimeo.com'],                          name: 'Vimeo',          icon: 'vimeo' },
    { domains: ['netflix.com'],                        name: 'Netflix',        icon: 'netflix' },
    { domains: ['dribbble.com'],                       name: 'Dribbble',       icon: 'dribbble' },
    { domains: ['behance.net'],                        name: 'Behance',        icon: 'behance' },
    { domains: ['figma.com'],                          name: 'Figma',          icon: 'vector-bezier' },
    { domains: ['dev.to'],                             name: 'DEV',            icon: 'code-tags' },
    { domains: ['news.ycombinator.com'],               name: 'Hacker News',    icon: 'newspaper-variant' },
    { domains: ['pinterest.com', 'pin.it'],            name: 'Pinterest',      icon: 'pinterest' },
];

export function getPlatform(url: string): { name: string; icon: string } | null {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        const match = PLATFORMS.find(p =>
            p.domains.some(d => hostname === d || hostname.endsWith('.' + d))
        );
        const result = match ? { name: match.name, icon: match.icon } : null;
        console.log('[getPlatform] returned:', JSON.stringify(result), 'for hostname:', hostname);
        return result;
    } catch {
        console.log('[getPlatform] returned: null (invalid URL)');
        return null;
    }
}
