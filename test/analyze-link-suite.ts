// Offline test of analyzeLink()'s title-merge gating (plan §1.1) — the core
// safety mechanism of Phase 1: a response classifyStatus() has already
// flagged as auth-gated/bot-blocked/rate-limited must never have its own
// <title> promoted as if it were the page's real title.
//
// This is the one analyzeLink()-level case worth a real (non-live) test: it
// is the most safety-critical rule in Phase 1, and unlike
// test/replay-export.ts it can run with no network and in CI. Everything
// else about Phase 1 (the isPlaceholderTitle cases) is covered directly and
// more simply in test/placeholder-titles-suite.ts.
//
// Uses analyzeLink()'s injectable `deps` parameter (utils/analyzeLink.ts) to
// swap in fixed fetchMetadata/fetchOEmbed results — no module-mocking. An
// earlier version of this file tried patching Module._resolveFilename the
// way test/shim.ts does for react-native/expo-sqlite; that has no effect
// here because ./linkPreview and ./oEmbed are ESM imports resolved by tsx's
// own loader hooks, not require() — hence the injectable parameter instead.
//
// Usage: npx tsx test/analyze-link-suite.ts

import './shim';

import { analyzeLink } from '../utils/analyzeLink';
import type { LinkPreviewResult } from '../utils/linkPreview';
import type { OEmbedResult } from '../utils/oEmbed';

interface Case {
  name: string;
  url: string;
  metadata: LinkPreviewResult | null;
  oEmbed: OEmbedResult | null;
  expect: {
    /** The gated/placeholder title must never come through verbatim. Below
     * that, the fallback chain is free to do whatever it normally does
     * (raw i18n key, or extractTitleFromUrlSlug producing something like
     * "Some Course" from the URL path) — that's correct, existing
     * behaviour this test isn't re-verifying. */
    titleNotPromoted: boolean;
    title?: string;
    isAuthGated: boolean;
  };
}

// udemy.com has no entry in utils/platformRegistry.ts's PLATFORMS (confirmed
// during Phase 1 exploration), so hasOEmbedProvider is false for it and
// fetchOEmbedFn is never even called - keeps these cases focused purely on
// the metadata/isAuthGated path being tested.
const CASES: Case[] = [
  {
    name: 'Cloudflare 403 challenge page: title must NOT be promoted',
    url: 'https://www.udemy.com/course/some-course/',
    metadata: {
      title: 'Just a moment...',
      description: '', images: [], favicons: [],
      resolvedUrl: 'https://www.udemy.com/course/some-course/',
      httpStatus: 403,
    },
    oEmbed: null,
    expect: { titleNotPromoted: true, isAuthGated: true },
  },
  {
    name: 'a real, ordinary 200 page: title IS promoted (control case - the gate must not over-fire)',
    url: 'https://www.udemy.com/course/some-course/',
    metadata: {
      title: 'k6 Performance Testing Masterclass: From Basics to Advanced',
      description: 'Learn k6', images: [], favicons: [],
      resolvedUrl: 'https://www.udemy.com/course/some-course/',
      httpStatus: 200,
    },
    oEmbed: null,
    expect: { titleNotPromoted: false, title: 'k6 Performance Testing Masterclass: From Basics to Advanced', isAuthGated: false },
  },
  {
    name: '401 auth wall: title must NOT be promoted',
    url: 'https://www.udemy.com/course/some-course/',
    metadata: {
      title: 'Sign in to continue',
      description: '', images: [], favicons: [],
      resolvedUrl: 'https://www.udemy.com/course/some-course/',
      httpStatus: 401,
    },
    oEmbed: null,
    expect: { titleNotPromoted: true, isAuthGated: true },
  },
  {
    name: '429 rate-limited: title must NOT be promoted',
    url: 'https://www.udemy.com/course/some-course/',
    metadata: {
      title: 'Too Many Requests',
      description: '', images: [], favicons: [],
      resolvedUrl: 'https://www.udemy.com/course/some-course/',
      httpStatus: 429,
    },
    oEmbed: null,
    expect: { titleNotPromoted: true, isAuthGated: true },
  },
  {
    name: '200 OK but the body is a known placeholder (Threads login wall): title must NOT be promoted',
    url: 'https://www.threads.com/?error=invalid_post',
    metadata: {
      title: 'Threads • Log in',
      description: 'Join Threads to share ideas...', images: [], favicons: [],
      resolvedUrl: 'https://www.threads.com/?error=invalid_post',
      httpStatus: 200,
    },
    oEmbed: null,
    // threads.com also has no PLATFORMS entry, so this exercises §1.2's
    // isPlaceholderTitle path (httpStatus 200 -> isAuthGated stays false)
    // through the same analyzeLink() call, not just §1.1's isAuthGated path.
    expect: { titleNotPromoted: true, isAuthGated: false },
  },
];

async function main(): Promise<void> {
  let passed = 0;
  let failed = 0;

  for (const c of CASES) {
    const result = await analyzeLink(c.url, {
      fetchMetadata: async () => c.metadata as LinkPreviewResult,
      fetchOEmbedFn: async () => c.oEmbed,
    });

    const failures: string[] = [];
    const badTitle = c.metadata?.title;
    const notPromoted = !badTitle || result.title !== badTitle;
    if (notPromoted !== c.expect.titleNotPromoted) {
      failures.push(`titleNotPromoted: expected ${c.expect.titleNotPromoted}, got ${notPromoted} (title was ${JSON.stringify(result.title)}, bad candidate was ${JSON.stringify(badTitle)})`);
    }
    if (c.expect.title !== undefined && result.title !== c.expect.title) {
      failures.push(`title: expected ${JSON.stringify(c.expect.title)}, got ${JSON.stringify(result.title)}`);
    }
    if (result.isAuthGated !== c.expect.isAuthGated) {
      failures.push(`isAuthGated: expected ${c.expect.isAuthGated}, got ${result.isAuthGated}`);
    }

    if (failures.length === 0) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      console.log(`FAIL    ${c.name}`);
      for (const f of failures) console.log(`          ${f}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
