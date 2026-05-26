export interface PlatformEntry {
  name: string;
  domains: string[];
  icon: string;
  oEmbedEndpoint?: (url: string) => string;
  oEmbedComplete?: boolean;
}

export const PLATFORMS: PlatformEntry[] = [
  // ── Video ────────────────────────────────────────────────────────────────
  {
    name: 'YouTube',
    domains: ['youtube.com', 'youtu.be'],
    icon: 'youtube',
    oEmbedEndpoint: (url) => `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    oEmbedComplete: true,
  },
  {
    name: 'Vimeo',
    domains: ['vimeo.com'],
    icon: 'vimeo',
    oEmbedEndpoint: (url) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
    oEmbedComplete: true,
  },
  {
    name: 'TikTok',
    domains: ['tiktok.com', 'vm.tiktok.com'],
    icon: 'music-note',
    oEmbedEndpoint: (url) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
    oEmbedComplete: true,
  },
  {
    name: 'Twitch',
    domains: ['twitch.tv'],
    icon: 'twitch',
    oEmbedEndpoint: (url) => `https://www.twitch.tv/services/oembed?url=${encodeURIComponent(url)}`,
    oEmbedComplete: true,
  },
  {
    name: 'Dailymotion',
    domains: ['dailymotion.com', 'dai.ly'],
    icon: 'play-circle',
    oEmbedEndpoint: (url) => `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(url)}&format=json`,
    oEmbedComplete: true,
  },
  {
    name: 'Wistia',
    domains: ['wistia.com', 'wi.st'],
    icon: 'play-circle',
    oEmbedEndpoint: (url) => `https://fast.wistia.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Netflix',
    domains: ['netflix.com'],
    icon: 'netflix',
  },

  // ── Music / Audio ────────────────────────────────────────────────────────
  {
    name: 'Spotify',
    domains: ['open.spotify.com', 'spotify.com'],
    icon: 'spotify',
    oEmbedEndpoint: (url) => `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
    oEmbedComplete: true,
  },
  {
    name: 'SoundCloud',
    domains: ['soundcloud.com'],
    icon: 'soundcloud',
    oEmbedEndpoint: (url) => `https://soundcloud.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Mixcloud',
    domains: ['mixcloud.com'],
    icon: 'music',
    oEmbedEndpoint: (url) => `https://app.mixcloud.com/oembed/?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Bandcamp',
    domains: ['bandcamp.com'],
    icon: 'music',
    oEmbedEndpoint: (url) => `https://bandcamp.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  },

  // ── Social ───────────────────────────────────────────────────────────────
  {
    name: 'Twitter',
    domains: ['twitter.com', 'x.com'],
    icon: 'twitter',
    oEmbedEndpoint: (url) => `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Reddit',
    domains: ['reddit.com', 'redd.it'],
    icon: 'reddit',
    oEmbedEndpoint: (url) => `https://www.reddit.com/oembed?url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Instagram',
    domains: ['instagram.com'],
    icon: 'instagram',
    oEmbedEndpoint: (url) => `https://graph.facebook.com/v18.0/instagram_oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Facebook',
    domains: ['facebook.com', 'fb.com'],
    icon: 'facebook',
  },
  {
    name: 'LinkedIn',
    domains: ['linkedin.com'],
    icon: 'linkedin',
  },
  {
    name: 'Pinterest',
    domains: ['pinterest.com', 'pin.it'],
    icon: 'pinterest',
    oEmbedEndpoint: (url) => `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Tumblr',
    domains: ['tumblr.com'],
    icon: 'tumblr',
    oEmbedEndpoint: (url) => `https://www.tumblr.com/oembed/1.0?url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Discord',
    domains: ['discord.com', 'discord.gg'],
    icon: 'discord',
  },
  {
    name: 'Slack',
    domains: ['slack.com'],
    icon: 'slack',
  },

  // ── Dev / Tech ───────────────────────────────────────────────────────────
  {
    name: 'GitHub',
    domains: ['github.com'],
    icon: 'github',
  },
  {
    name: 'CodePen',
    domains: ['codepen.io'],
    icon: 'codepen',
    oEmbedEndpoint: (url) => `https://codepen.io/api/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Stack Overflow',
    domains: ['stackoverflow.com'],
    icon: 'stack-overflow',
  },
  {
    name: 'DEV',
    domains: ['dev.to'],
    icon: 'code-tags',
  },
  {
    name: 'Hacker News',
    domains: ['news.ycombinator.com'],
    icon: 'newspaper-variant',
  },
  {
    name: 'Figma',
    domains: ['figma.com'],
    icon: 'vector-bezier',
  },
  {
    name: 'Loom',
    domains: ['loom.com'],
    icon: 'video',
    oEmbedEndpoint: (url) => `https://www.loom.com/v1/oembed?url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Speaker Deck',
    domains: ['speakerdeck.com'],
    icon: 'presentation',
    oEmbedEndpoint: (url) => `https://speakerdeck.com/oembed.json?url=${encodeURIComponent(url)}`,
  },

  // ── Publishing / Blogs ───────────────────────────────────────────────────
  {
    name: 'Medium',
    domains: ['medium.com'],
    icon: 'medium',
  },
  {
    name: 'WordPress.com',
    domains: ['wordpress.com'],
    icon: 'wordpress',
    oEmbedEndpoint: (url) => `https://public-api.wordpress.com/oembed/?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'SlideShare',
    domains: ['slideshare.net'],
    icon: 'presentation',
    oEmbedEndpoint: (url) => `https://www.slideshare.net/api/oembed/2?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Issuu',
    domains: ['issuu.com'],
    icon: 'book-open',
    oEmbedEndpoint: (url) => `https://issuu.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'DeviantArt',
    domains: ['deviantart.com', 'fav.me'],
    icon: 'palette',
    oEmbedEndpoint: (url) => `https://backend.deviantart.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  },

  // ── Photos ───────────────────────────────────────────────────────────────
  {
    name: 'Flickr',
    domains: ['flickr.com', 'flic.kr'],
    icon: 'image',
    oEmbedEndpoint: (url) => `https://www.flickr.com/services/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Giphy',
    domains: ['giphy.com', 'gph.is'],
    icon: 'gif',
    oEmbedEndpoint: (url) => `https://giphy.com/services/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Dribbble',
    domains: ['dribbble.com'],
    icon: 'dribbble',
    oEmbedEndpoint: (url) => `https://dribbble.com/shots/oembed?url=${encodeURIComponent(url)}&format=json`,
  },
  {
    name: 'Behance',
    domains: ['behance.net'],
    icon: 'behance',
  },

  // ── Reference ────────────────────────────────────────────────────────────
  {
    name: 'Wikipedia',
    domains: ['wikipedia.org'],
    icon: 'wikipedia',
  },
  {
    name: 'Kickstarter',
    domains: ['kickstarter.com'],
    icon: 'rocket-launch',
    oEmbedEndpoint: (url) => `https://www.kickstarter.com/services/oembed?url=${encodeURIComponent(url)}`,
  },

  // ── Shopping ─────────────────────────────────────────────────────────────
  {
    name: 'Amazon',
    domains: ['amazon.com', 'amazon.co.uk', 'amazon.ca', 'amazon.de', 'amazon.fr', 'amazon.in', 'amazon.co.jp', 'amzn.to'],
    icon: 'amazon',
  },

  // ── Productivity ─────────────────────────────────────────────────────────
  {
    name: 'Google',
    domains: ['google.com'],
    icon: 'google',
  },
  {
    name: 'Notion',
    domains: ['notion.so', 'notion.site'],
    icon: 'note-text',
  },
];
