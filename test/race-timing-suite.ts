// Offline test of analyzeLink()'s fetch-racing behaviour (plan §2.1) — the
// actual point of the change: whichever of metadata/oEmbed settles first
// with a usable title should let analyzeLink() return quickly instead of
// blocking on the slower one, while still capturing the slower one's fields
// if it lands within the grace window.
//
// test/analyze-link-suite.ts already covers the field-merge RESULT with
// instantly-resolving mocks; this file is specifically about the TIMING,
// using deps.fetchMetadata/deps.fetchOEmbedFn with artificial delays.
//
// Usage: npx tsx test/race-timing-suite.ts

import './shim';

import { analyzeLink } from '../utils/analyzeLink';
import type { LinkPreviewResult } from '../utils/linkPreview';
import type { OEmbedResult } from '../utils/oEmbed';

function delayed<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

// youtube.com has a real PLATFORMS entry (utils/platformRegistry.ts), so
// hasOEmbedProvider is true and fetchOEmbedFn actually gets called — needed
// for every case here except the "no oEmbed provider" control isn't tested
// separately since that path is unchanged by §2.1.
const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

interface Result { name: string; pass: boolean; detail?: string }
const results: Result[] = [];

function check(name: string, condition: boolean, detail?: string): void {
  results.push({ name, pass: condition, detail });
}

async function main(): Promise<void> {
  // ── Case A: fast metadata, slow (2s) oEmbed — must not wait for oEmbed ──
  {
    const start = Date.now();
    const result = await analyzeLink(YOUTUBE_URL, {
      fetchMetadata: async () => delayed<LinkPreviewResult>({
        title: 'Metadata Title', description: '', images: [], favicons: [],
        resolvedUrl: YOUTUBE_URL, httpStatus: 200,
      }, 10),
      fetchOEmbedFn: async () => delayed<OEmbedResult | null>({
        title: 'oEmbed Title (arrives too late)', thumbnail: null, author: null,
        description: null, provider: 'YouTube',
      }, 2000),
    });
    const elapsed = Date.now() - start;
    check('A: does not wait 2s for a slow oEmbed once metadata has a title',
      elapsed < 1200, `elapsed=${elapsed}ms (must be well under the 2000ms oEmbed delay)`);
    check('A: uses metadata\'s title, not the late oEmbed title',
      result.title === 'Metadata Title', `title=${JSON.stringify(result.title)}`);
  }

  // ── Case B: fast oEmbed, slow (2s) metadata — must not wait for metadata ─
  {
    const start = Date.now();
    const result = await analyzeLink(YOUTUBE_URL, {
      fetchMetadata: async () => delayed<LinkPreviewResult>({
        title: 'Metadata Title (arrives too late)', description: '', images: [], favicons: [],
        resolvedUrl: YOUTUBE_URL, httpStatus: 200,
      }, 2000),
      fetchOEmbedFn: async () => delayed<OEmbedResult | null>({
        title: 'oEmbed Title', thumbnail: null, author: null, description: null, provider: 'YouTube',
      }, 10),
    });
    const elapsed = Date.now() - start;
    check('B: does not wait 2s for slow metadata once oEmbed has a title',
      elapsed < 1200, `elapsed=${elapsed}ms`);
    check('B: uses oEmbed\'s title', result.title === 'oEmbed Title', `title=${JSON.stringify(result.title)}`);
  }

  // ── Case C: both fast — merge still combines fields from both ───────────
  {
    const start = Date.now();
    const result = await analyzeLink(YOUTUBE_URL, {
      fetchMetadata: async () => delayed<LinkPreviewResult>({
        title: '', description: 'HTML description', images: [], favicons: [],
        resolvedUrl: YOUTUBE_URL, httpStatus: 200,
      }, 10),
      fetchOEmbedFn: async () => delayed<OEmbedResult | null>({
        title: 'oEmbed Title', thumbnail: null, author: null, description: null, provider: 'YouTube',
      }, 30),
    });
    const elapsed = Date.now() - start;
    check('C: both-fast case resolves quickly', elapsed < 500, `elapsed=${elapsed}ms`);
    check('C: title comes from oEmbed', result.title === 'oEmbed Title', `title=${JSON.stringify(result.title)}`);
    check('C: description comes from HTML metadata (oEmbed had none)',
      result.description === 'HTML description', `description=${JSON.stringify(result.description)}`);
  }

  // ── Case D: first-settled has no title — must wait for the other fully ──
  {
    const start = Date.now();
    const result = await analyzeLink(YOUTUBE_URL, {
      fetchMetadata: async () => delayed<LinkPreviewResult>({
        title: '', description: '', images: [], favicons: [],
        resolvedUrl: YOUTUBE_URL, httpStatus: 200,
      }, 10),
      fetchOEmbedFn: async () => delayed<OEmbedResult | null>({
        title: 'oEmbed Title (the only real content)', thumbnail: null, author: null,
        description: null, provider: 'YouTube',
      }, 300),
    });
    const elapsed = Date.now() - start;
    check('D: waits past the grace window for the only source with real content',
      elapsed >= 280, `elapsed=${elapsed}ms (must be close to the full 300ms oEmbed delay, not cut off at ~600ms grace from a title-less first-settle)`);
    check('D: gets the title once it arrives',
      result.title === 'oEmbed Title (the only real content)', `title=${JSON.stringify(result.title)}`);
  }

  // ── Case E: slower source lands within the grace window — still merged ──
  {
    const start = Date.now();
    const result = await analyzeLink(YOUTUBE_URL, {
      fetchMetadata: async () => delayed<LinkPreviewResult>({
        title: 'Metadata Title', description: '', images: [], favicons: [],
        resolvedUrl: YOUTUBE_URL, httpStatus: 200,
      }, 10),
      fetchOEmbedFn: async () => delayed<OEmbedResult | null>({
        // Empty title so it doesn't override metadata's (oEmbed only "wins"
        // a field it actually provided) - description is what this case
        // checks gets captured despite arriving after the first-settled one.
        title: '', thumbnail: null, author: null, description: 'oEmbed description', provider: 'YouTube',
      }, 300), // 300ms < RACE_GRACE_MS (600ms) - should land in time
    });
    const elapsed = Date.now() - start;
    check('E: a slower source landing within the grace window is captured',
      result.description === 'oEmbed description', `description=${JSON.stringify(result.description)}`);
    check('E: total time reflects the actual 300ms arrival, not the full 600ms grace ceiling',
      elapsed < 550, `elapsed=${elapsed}ms`);
  }

  let passed = 0;
  let failed = 0;
  for (const r of results) {
    if (r.pass) { passed++; console.log(`ok      ${r.name}${r.detail ? `  (${r.detail})` : ''}`); }
    else { failed++; console.log(`FAIL    ${r.name}`); console.log(`          ${r.detail}`); }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
