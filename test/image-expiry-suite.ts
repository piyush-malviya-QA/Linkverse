// Offline gate for utils/imageExpiry.ts: signed CDN preview URLs must be
// recognised as expiring (so utils/refreshLinkImage.ts re-scrapes them) and
// plain image URLs must never be. No network.
//
// Usage: npx tsx test/image-expiry-suite.ts

import './shim';

import { getImageExpiry, isImageExpiringSoon } from '../utils/imageExpiry';
import { getValidThumbnail } from '../utils/imageValidator';
import { analyzeLink } from '../utils/analyzeLink';
import type { LinkPreviewResult } from '../utils/linkPreview';

// The URL from the original bug report: 403 "URL signature expired".
const REPORTED_FBCDN =
  'https://instagram.fnag4-2.fna.fbcdn.net/v/t39.30808-6/707545315_1528465948807803_2413297713121336040_n.jpg' +
  '?stp=dst-jpg_e35_tt6&_nc_cat=106&ccb=7-5&_nc_sid=58cdad&_nc_ohc=pI4xED3Pe9QQ7kNvwFRxBH-' +
  '&_nc_ht=instagram.fnag4-2.fna&oh=00_AQAEsWgJrcTK07wIbFUhGhHGGE22zCZP7-2nHjhmO5vdMg&oe=6A4AF7D3';

const NOW = Date.UTC(2026, 8, 25); // 2026-09-25
const hex = (ms: number) => Math.floor(ms / 1000).toString(16).toUpperCase();
const DAY = 86_400_000;

interface Case {
  name: string;
  run: () => unknown | Promise<unknown>;
  expect: unknown;
}

function metadata(images: string[], httpStatus = 200): LinkPreviewResult {
  return {
    title: 'A post', description: '', images, favicons: [],
    resolvedUrl: 'https://www.instagram.com/p/example/', httpStatus,
  };
}

const CASES: Case[] = [
  {
    name: 'reported fbcdn URL: oe is hex unix seconds (2026-07-06)',
    run: () => getImageExpiry(REPORTED_FBCDN),
    expect: 0x6a4af7d3 * 1000,
  },
  {
    name: 'reported fbcdn URL is expired',
    run: () => isImageExpiringSoon(REPORTED_FBCDN, 0, NOW),
    expect: true,
  },
  {
    name: 'cdninstagram URL expiring in 24h is within the 48h horizon',
    run: () => isImageExpiringSoon(`https://scontent.cdninstagram.com/v/a.jpg?oe=${hex(NOW + DAY)}`, 2 * DAY, NOW),
    expect: true,
  },
  {
    name: 'fbcdn URL expiring in 10 days is not due yet',
    run: () => isImageExpiringSoon(`https://scontent.xx.fbcdn.net/v/a.jpg?oe=${hex(NOW + 10 * DAY)}`, 2 * DAY, NOW),
    expect: false,
  },
  {
    name: 'fbcdn URL without oe has no expiry',
    run: () => getImageExpiry('https://scontent.xx.fbcdn.net/v/a.jpg?_nc_cat=1'),
    expect: null,
  },
  {
    name: 'CloudFront Expires (unix seconds)',
    run: () => getImageExpiry('https://d1.cloudfront.net/a.jpg?Expires=1790000000&Signature=x&Key-Pair-Id=y'),
    expect: 1790000000 * 1000,
  },
  {
    name: 'S3 SigV4: X-Amz-Date + X-Amz-Expires',
    run: () => getImageExpiry('https://b.s3.amazonaws.com/a.jpg?X-Amz-Date=20260925T000000Z&X-Amz-Expires=3600'),
    expect: NOW + 3600 * 1000,
  },
  {
    name: 'plain image URL has no expiry',
    run: () => getImageExpiry('https://i.ytimg.com/vi/abc/maxresdefault.jpg'),
    expect: null,
  },
  {
    name: 'oe on a non-Meta host is ignored',
    run: () => getImageExpiry('https://example.com/a.jpg?oe=6A4AF7D3'),
    expect: null,
  },
  {
    name: 'garbage input is null, not a throw',
    run: () => getImageExpiry('not a url'),
    expect: null,
  },
  {
    name: 'validator rejects an already-expired signed URL at save time',
    run: () => getValidThumbnail(REPORTED_FBCDN, 'instagram.com'),
    expect: undefined,
  },
  {
    name: 'validator keeps a still-valid fbcdn URL',
    run: () => {
      const u = `https://scontent.xx.fbcdn.net/v/a.jpg?oe=${hex(Date.now() + 10 * DAY)}`;
      return getValidThumbnail(u, 'instagram.com') === u;
    },
    expect: true,
  },
  {
    // The whole point of the imageExpiresAt column: analyzeLink() must
    // populate it from the chosen image's own signature at save time, not
    // leave utils/refreshLinkImage.ts to discover it later by re-parsing.
    name: 'analyzeLink() stores the signed image\'s own expiry as an ISO string',
    run: async () => {
      const freshUrl = `https://scontent.xx.fbcdn.net/v/a.jpg?oe=${hex(Date.now() + 10 * DAY)}`;
      const result = await analyzeLink('https://www.instagram.com/p/example/', {
        fetchMetadata: async () => metadata([freshUrl]),
        fetchOEmbedFn: async () => null,
      });
      return result.image === freshUrl
        && result.imageExpiresAt === new Date(getImageExpiry(freshUrl)!).toISOString();
    },
    expect: true,
  },
  {
    name: 'analyzeLink() leaves imageExpiresAt unset for a plain, unsigned image',
    run: async () => {
      const result = await analyzeLink('https://example.com/post', {
        fetchMetadata: async () => metadata(['https://example.com/og.jpg']),
        fetchOEmbedFn: async () => null,
      });
      return result.imageExpiresAt;
    },
    expect: undefined,
  },
];

async function main(): Promise<void> {
  let passed = 0;
  let failed = 0;

  for (const c of CASES) {
    const actual = await c.run();
    if (actual === c.expect) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      console.log(`FAIL    ${c.name}`);
      console.log(`          expected: ${JSON.stringify(c.expect)}  actual: ${JSON.stringify(actual)}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
