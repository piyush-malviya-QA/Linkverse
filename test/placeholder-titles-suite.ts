// Offline accuracy gate for isPlaceholderTitle(). No network, no fixtures —
// pure function over (title, url). Covers the 3 confirmed real-world cases
// from test/replay-export.ts (see the plan's "Real-world evidence" section)
// plus negative cases: a false positive here would discard a page's
// genuinely short, legitimate title, which is worse than the bug being
// fixed, so the negative cases matter as much as the positive ones.
//
// Usage: npx tsx test/placeholder-titles-suite.ts

import './shim';

import { isPlaceholderTitle } from '../utils/placeholderTitles';

interface Case {
  name: string;
  title: string;
  url: string;
  expect: boolean;
}

const CASES: Case[] = [
  // ── Confirmed real cases (must be caught) ─────────────────────────────
  {
    name: 'Cloudflare challenge page (Udemy, confirmed)',
    title: 'Just a moment...',
    url: 'https://www.udemy.com/course/k6-performance-testing-masterclass-from-basics-to-advanced/',
    expect: true,
  },
  {
    name: 'Threads login wall after a dead-post redirect (confirmed)',
    title: 'Threads • Log in',
    url: 'https://www.threads.com/?error=invalid_post',
    expect: true,
  },
  {
    name: 'YouTube empty-shell bare site name (confirmed)',
    title: 'YouTube',
    url: 'https://m.youtube.com/shorts/HaIFaalxo90',
    expect: true,
  },
  {
    name: 'bare platform name is case-insensitive',
    title: 'youtube',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    expect: true,
  },
  {
    name: 'bare platform name with incidental whitespace',
    title: '  YouTube  ',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    expect: true,
  },

  // ── Negative cases: must NOT be flagged ─────────────────────────────────
  {
    name: 'real YouTube video title is untouched',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video)',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    expect: false,
  },
  {
    name: 'a page legitimately titled "Home" on an unrelated domain',
    title: 'Home',
    url: 'https://example.com/',
    expect: false,
  },
  {
    name: 'bare platform name on a domain that is NOT that platform',
    // "YouTube" only counts as a placeholder on a youtube.com URL - the same
    // string on an unrelated domain is just that page's real (if odd) title.
    title: 'YouTube',
    url: 'https://example.com/some-article-about-youtube',
    expect: false,
  },
  {
    name: 'Threads real post title is untouched',
    title: 'RammCodes | Developer Advocate (@rammcodes_) on Threads',
    url: 'https://www.threads.com/@rammcodes_/post/abc123',
    expect: false,
  },
  {
    name: 'empty title is not a placeholder (handled separately by the fallback chain)',
    title: '',
    url: 'https://example.com/',
    expect: false,
  },
  {
    name: 'whitespace-only title is not a placeholder',
    title: '   ',
    url: 'https://example.com/',
    expect: false,
  },
  {
    name: 'a domain with no registered platform never matches the bare-name check',
    title: 'Substack',
    url: 'https://overreacted.io/some-post/',
    expect: false,
  },
];

function main(): void {
  let passed = 0;
  let failed = 0;

  for (const c of CASES) {
    const actual = isPlaceholderTitle(c.title, c.url);
    if (actual === c.expect) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      console.log(`FAIL    ${c.name}`);
      console.log(`          title: ${JSON.stringify(c.title)}  url: ${c.url}`);
      console.log(`          expected: ${c.expect}  actual: ${actual}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
