// Fixed URL corpus for the live harness.
//
// Every entry is chosen to exercise a specific branch of the pipeline, not for
// coverage breadth. Third-party pages rot and bot policies change, so
// assertions here are deliberately LOOSE — `assert` entries must hold or the
// run fails; `observe` entries are tracked run-to-run but never fail the build.
// Exact-value accuracy assertions live in the offline parse suite instead.

export type Mode = 'assert' | 'observe';

export interface CorpusEntry {
  id: string;
  url: string;
  /** Which pipeline branch this entry is here to exercise. */
  exercises: string;
  mode: Mode;
  expect?: {
    /** Title must not be the i18n fallback key — i.e. extraction produced something. */
    realTitle?: boolean;
    hasImage?: boolean;
    hasDescription?: boolean;
    status?: 'ok' | 'dead' | 'unknown';
    /** At least one of these prefixes must match resolvedUrl (shortener expansion correctness; mobile/desktop subdomains both count). */
    resolvesToOneOf?: string[];
    /** Title must contain no U+FFFD and no classic mojibake bigrams. */
    cleanEncoding?: boolean;
  };
}

export const CORPUS: CorpusEntry[] = [
  // ── oEmbed providers (plan §1.1, §3.5) ────────────────────────────────────
  { id: 'youtube-watch', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    exercises: 'oEmbed provider + HTML race', mode: 'assert',
    expect: { realTitle: true, hasImage: true, status: 'ok' } },
  { id: 'youtube-short', url: 'https://youtu.be/dQw4w9WgXcQ',
    exercises: 'local shortener expansion (§1.5)', mode: 'assert',
    expect: { realTitle: true, resolvesToOneOf: ['https://www.youtube.com/watch', 'https://m.youtube.com/watch'], status: 'ok' } },
  { id: 'youtube-short-timestamp', url: 'https://youtu.be/dQw4w9WgXcQ?t=42',
    exercises: 'shortener expansion must preserve query', mode: 'assert',
    expect: { realTitle: true, resolvesToOneOf: ['https://www.youtube.com/watch', 'https://m.youtube.com/watch'] } },
  { id: 'vimeo', url: 'https://vimeo.com/148751763',
    exercises: 'oEmbed with description', mode: 'observe', expect: { realTitle: true } },
  { id: 'spotify', url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
    exercises: 'oEmbed, QUIC hint', mode: 'observe', expect: { realTitle: true } },

  // ── Bot-walled / UA-gated (plan §3.3) ─────────────────────────────────────
  { id: 'instagram-post', url: 'https://www.instagram.com/p/C1234567890/',
    exercises: 'facebookexternalhit UA + empty-shell oEmbed guard', mode: 'observe' },
  { id: 'x-post', url: 'https://x.com/elonmusk/status/1519480761749016577',
    exercises: 'Twitterbot UA', mode: 'observe' },
  { id: 'linkedin-post', url: 'https://www.linkedin.com/posts/satyanadella_activity-7000000000000000000-abcd',
    exercises: 'LinkedInBot UA, frequently 403', mode: 'observe' },
  { id: 'amazon-product', url: 'https://www.amazon.in/dp/B0BDHWDR12',
    exercises: 'aggressive bot wall, 403/503', mode: 'observe' },
  { id: 'flipkart-product', url: 'https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4',
    exercises: 'Googlebot UA + 260KB head (§1.5 removes the shortener hop)', mode: 'observe',
    expect: { realTitle: true } },

  // ── Plain HTML extraction ─────────────────────────────────────────────────
  { id: 'wikipedia-article', url: 'https://en.wikipedia.org/wiki/HTTP_persistent_connection',
    exercises: 'clean og tags, large body', mode: 'assert',
    // hasDescription intentionally omitted: whether a stub article carries
    // <meta name="description"> depends on Wikipedia's own template for that
    // page, which is outside our control - a run against real corpus data
    // (see the export-replay script) is a better accuracy signal than this.
    expect: { realTitle: true, status: 'ok', cleanEncoding: true } },
  { id: 'wikipedia-large', url: 'https://en.wikipedia.org/wiki/World_War_II',
    exercises: 'multi-MB page, early-abort budget (§5.1/§5.4)', mode: 'observe',
    expect: { realTitle: true } },
  { id: 'mdn-doc', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Range',
    exercises: 'SPA-ish docs site with SSR og tags', mode: 'assert',
    expect: { realTitle: true, status: 'ok' } },
  { id: 'github-repo', url: 'https://github.com/expo/expo',
    exercises: 'og tags + rel=icon variants', mode: 'assert',
    expect: { realTitle: true, hasImage: true, status: 'ok' } },
  { id: 'reddit-post', url: 'https://www.reddit.com/r/reactnative/comments/1abcdef/',
    exercises: 'oEmbed + heavy bot gating', mode: 'observe' },
  { id: 'substack-note', url: 'https://substack.com/@substack/note/c-12345678',
    exercises: 'note title derived from first description line', mode: 'observe' },
  { id: 'plain-blog', url: 'https://overreacted.io/a-complete-guide-to-useeffect/',
    exercises: 'static blog, minimal head', mode: 'assert',
    expect: { realTitle: true, status: 'ok', cleanEncoding: true } },
  { id: 'news-jsonld', url: 'https://www.bbc.com/news',
    exercises: 'JSON-LD @graph extraction', mode: 'observe', expect: { realTitle: true } },

  // ── Encoding (plan §3.1 — these are the mojibake regression guards) ───────
  // Non-UTF-8 pages. On Android these currently decode as UTF-8 unconditionally
  // (BrowserFetchModule.kt), so `cleanEncoding` is expected to FAIL on device
  // until §3.1 lands. Under Node the adapter honours the charset, so a green
  // result here does NOT prove the native path is fixed.
  // If this entry takes ~20s, that is the app's blind-retry bug (plan §1.2)
  // firing on an unresponsive host, not necessarily this test being flaky -
  // the identical request is repeated once with the same 10s timeout.
  { id: 'shiftjis-page', url: 'https://www.aozora.gr.jp/',
    exercises: 'Shift_JIS decoding (§3.1)', mode: 'observe', expect: { cleanEncoding: true } },
  { id: 'latin1-page', url: 'https://www.iana.org/domains/reserved',
    exercises: 'ISO-8859-1 / non-ASCII title', mode: 'observe', expect: { cleanEncoding: true } },
  { id: 'cyrillic-page', url: 'https://ru.wikipedia.org/wiki/HTTP',
    exercises: 'non-Latin UTF-8 title', mode: 'assert',
    expect: { realTitle: true, cleanEncoding: true } },
  { id: 'cjk-page', url: 'https://ja.wikipedia.org/wiki/HTTP',
    exercises: 'CJK UTF-8 title', mode: 'assert',
    expect: { realTitle: true, cleanEncoding: true } },

  // ── Failure classification (plan §1.2) ────────────────────────────────────
  { id: 'dead-host', url: 'https://linkverse-harness-nonexistent.invalid/',
    exercises: 'DNS failure — must not retry identically (§1.2)', mode: 'assert',
    expect: { status: 'unknown' } },
  { id: 'http-404', url: 'https://github.com/linkverse-harness/definitely-not-a-real-repo',
    exercises: '404 classification', mode: 'assert', expect: { status: 'dead' } },
  { id: 'http-500', url: 'https://httpbin.org/status/500',
    exercises: '5xx classification', mode: 'observe', expect: { status: 'unknown' } },
  { id: 'http-403', url: 'https://httpbin.org/status/403',
    exercises: 'bot_blocked classification + UA ladder (§3.3)', mode: 'observe' },
  { id: 'redirect-chain', url: 'https://httpbin.org/redirect-to?url=https%3A%2F%2Fgithub.com%2Fexpo%2Fexpo&status_code=301',
    exercises: 'redirect following, finalUrl reporting', mode: 'observe' },

  // ── URL hygiene (plan §3.4) ───────────────────────────────────────────────
  { id: 'tracking-params', url: 'https://github.com/expo/expo?utm_source=harness&utm_medium=test&fbclid=abc123',
    exercises: 'tracking-param stripping', mode: 'assert',
    expect: { realTitle: true, resolvesToOneOf: ['https://github.com/expo/expo'] } },
  { id: 'www-variant', url: 'https://github.com/expo/expo/',
    exercises: 'trailing-slash canonicalization (§3.4)', mode: 'observe' },
  { id: 'bitly-short', url: 'https://bit.ly/3xamPle',
    exercises: 'generic shortener needing a network hop', mode: 'observe' },
];
