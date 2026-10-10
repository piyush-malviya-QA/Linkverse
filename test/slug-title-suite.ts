// Offline accuracy gate for extractTitleFromUrlSlug(). No network — pure
// function over a URL. Its result is shown as Quick Save's title at t=0,
// before analyzeLink() lands, so a wrong guess is visible to the user as if
// it were final: an opaque ID must yield null (the screen shows a shimmer),
// never a gibberish title. The confirmed case is a Threads share link,
// /share/BAZ9q-TqaV/, which was shown as "BAZ9q TqaV" until the real
// "Gilang Ramadhan (@g1langrmdn) on Threads" replaced it.
//
// Usage: npx tsx test/slug-title-suite.ts

import './shim';

import { extractTitleFromUrlSlug } from '../utils/analyzeLink';

interface Case {
  name: string;
  url: string;
  expect: string | null;
}

const CASES: Case[] = [
  // ── Opaque IDs: must NOT become a title ─────────────────────────────────
  {
    name: 'Threads share link ID (confirmed)',
    url: 'https://www.threads.com/share/BAZ9q-TqaV/',
    expect: null,
  },
  {
    name: 'Threads share link ID, all-caps first token (confirmed)',
    url: 'https://www.threads.com/share/BAPGU-PlEt/',
    expect: null,
  },
  {
    name: 'Instagram shortcode with - and _',
    url: 'https://www.instagram.com/p/DA1b-c_XyZ/',
    expect: null,
  },
  {
    name: 'YouTube Shorts ID with - and _',
    url: 'https://www.youtube.com/shorts/aB-cD_eF12',
    expect: null,
  },
  {
    name: 'Threads canonical post URL has no slug',
    url: 'https://www.threads.com/@g1langrmdn/post/DeS9dLLD04G',
    expect: null,
  },

  // ── Real slugs: must still produce a title ──────────────────────────────
  {
    name: 'plain lowercase article slug',
    url: 'https://example.com/blog/how-to-write-tests',
    expect: 'How To Write Tests',
  },
  {
    name: 'slug with a trailing hash (Medium)',
    url: 'https://medium.com/@someone/how-to-write-tests-3f2a1b',
    expect: 'How To Write Tests 3f2a1b',
  },
  {
    name: 'slug with an acronym among real words',
    url: 'https://example.com/blog/AWS-lambda-guide',
    expect: 'AWS Lambda Guide',
  },
  {
    name: 'underscore-separated slug',
    url: 'https://en.wikipedia.org/wiki/Link_rot',
    expect: 'Link Rot',
  },
  {
    name: 'skips an ID segment and uses a later real slug',
    url: 'https://example.com/aB-cD_eF12/real-article-title',
    expect: 'Real Article Title',
  },
];

function main(): void {
  let passed = 0;
  let failed = 0;

  for (const c of CASES) {
    const actual = extractTitleFromUrlSlug(c.url);
    if (actual === c.expect) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      console.log(`FAIL    ${c.name}`);
      console.log(`          url: ${c.url}`);
      console.log(`          expected: ${JSON.stringify(c.expect)}  actual: ${JSON.stringify(actual)}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
