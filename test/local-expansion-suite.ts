// Offline test of tryLocalExpansion() (plan §2.5) — deterministic shortener
// expansion that skips the network round trip entirely. No fixtures needed,
// pure function of a URL string.
//
// Usage: npx tsx test/local-expansion-suite.ts

import './shim';

import { tryLocalExpansion, isShortenerUrl } from '../utils/urlResolver';

interface Case {
  name: string;
  url: string;
  /** null means "must fall through to network resolution" */
  expect: string | null;
}

const CASES: Case[] = [
  {
    name: 'plain youtu.be short link',
    url: 'https://youtu.be/dQw4w9WgXcQ',
    expect: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  {
    name: 'youtu.be with a timestamp query param is preserved',
    url: 'https://youtu.be/dQw4w9WgXcQ?t=42',
    expect: 'https://www.youtube.com/watch?t=42&v=dQw4w9WgXcQ',
  },
  {
    name: 'youtu.be with multiple query params, all preserved',
    url: 'https://youtu.be/dQw4w9WgXcQ?t=42&si=abc123',
    expect: 'https://www.youtube.com/watch?t=42&si=abc123&v=dQw4w9WgXcQ',
  },
  {
    name: 'youtu.be with a www prefix still matches',
    url: 'https://www.youtu.be/dQw4w9WgXcQ',
    expect: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  {
    name: 'youtu.be with no id in the path falls through to network resolution',
    url: 'https://youtu.be/',
    expect: null,
  },
  {
    name: 'a non-shortener domain never expands',
    url: 'https://example.com/dQw4w9WgXcQ',
    expect: null,
  },
  {
    name: 'a shortener with no local expansion (bit.ly) falls through to network resolution',
    url: 'https://bit.ly/3xamPle',
    expect: null,
  },
  {
    name: 'flipkart.com is no longer classified as a shortener at all',
    url: 'https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4',
    expect: null, // no local expansion either way, but the real assertion is isShortenerUrl below
  },
];

function main(): void {
  let passed = 0;
  let failed = 0;

  for (const c of CASES) {
    const actual = tryLocalExpansion(c.url);
    if (actual === c.expect) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      console.log(`FAIL    ${c.name}`);
      console.log(`          expected: ${JSON.stringify(c.expect)}`);
      console.log(`          actual:   ${JSON.stringify(actual)}`);
    }
  }

  // flipkart.com must not trigger the serial HEAD/GET resolution hop at all
  // (plan §2.5's other half) - fkrt.co and dl.flipkart.com still should,
  // since those genuinely redirect to a canonical flipkart.com URL.
  const flipkartCases: [string, boolean][] = [
    ['https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4', false],
    ['https://fkrt.co/abc123', true],
    ['https://dl.flipkart.com/abc123', true],
  ];
  for (const [url, expectShortened] of flipkartCases) {
    const actual = isShortenerUrl(url);
    if (actual === expectShortened) {
      passed++;
      console.log(`ok      isShortenerUrl(${url}) === ${expectShortened}`);
    } else {
      failed++;
      console.log(`FAIL    isShortenerUrl(${url}): expected ${expectShortened}, got ${actual}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
