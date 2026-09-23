// Offline accuracy gate for HTML metadata extraction.
// Usage: npx tsx test/parse-suite.ts
//
// Runs parseHead() against committed fixtures. No network, no flake, so this
// can gate every change in the plan — unlike the live corpus, which depends on
// third-party sites staying up and on their bot policies.
//
// Cases marked `pending` encode behaviour the plan calls for but that is not
// implemented yet. A pending case that FAILS is expected and does not break the
// build; a pending case that PASSES is reported loudly, because it means the
// feature landed and the marker should be removed.

import './shim';

import * as fs from 'fs';
import * as path from 'path';
import { parseHead, type ParsedHead } from '../utils/linkPreview';

const FIXTURES = path.join(__dirname, 'fixtures');

interface Case {
  name: string;
  fixture: string;
  /** Document URL, used for relative-URL resolution. */
  url: string;
  expect: Partial<{
    title: string;
    description: string;
    images: string[];
    favicons: string[];
    author: string;
    /** Asserted as a prefix of the favicon list, ignoring extra candidates. */
    faviconsStartWith: string[];
  }>;
  pending?: string;
}

const CASES: Case[] = [
  {
    name: 'og tags beat <title>, meta description and twitter card',
    fixture: 'og-basic.html',
    url: 'https://example.com/post',
    expect: {
      title: 'OG Title Wins',
      description: 'OG description wins over meta description.',
      images: ['https://cdn.example.com/hero.jpg'],
      // apple-touch-icon-precomposed outranks apple-touch-icon outranks icon.
      faviconsStartWith: [
        'https://example.com/touch-precomposed.png',
        'https://example.com/touch-180.png',
        'https://example.com/favicon-16.png',
      ],
    },
  },
  {
    name: 'HTML entities decoded and relative URLs resolved against the page',
    fixture: 'entities-and-relative.html',
    url: 'https://example.com/blog/2024/post.html',
    expect: {
      title: "Ben & Jerry's “Best” — 2024",
      images: ['https://example.com/img/rel-hero.png'],
      faviconsStartWith: ['https://example.com/blog/icons/legacy.ico'],
    },
  },
  {
    name: 'JSON-LD fills gaps left by absent og tags',
    fixture: 'jsonld-only.html',
    url: 'https://example.com/news/item',
    expect: {
      // <title> is present, so it wins the title slot; JSON-LD supplies the rest.
      title: 'Spaced Title Tag',
      description: 'JSON-LD description.',
      images: ['https://example.com/jsonld-image.png'],
      author: 'Ada Lovelace',
    },
  },
  {
    name: 'meta tags parse with content= before property=',
    fixture: 'attr-order-reversed.html',
    url: 'https://example.com/x',
    expect: {
      title: 'Content-First Ordering',
      description: 'Description with content attribute first.',
      images: ['https://cdn.example.com/reversed.jpg'],
    },
  },
  {
    name: 'multi-token rel is matched; stylesheet/preload links are ignored',
    fixture: 'multi-token-rel.html',
    url: 'https://example.com/y',
    expect: {
      title: 'Multi Token Rel',
      // mask-icon (rank 3) outranks the "alternate icon" token (rank 2).
      favicons: ['https://example.com/mask.svg', 'https://example.com/alt-icon.png'],
    },
  },
  {
    name: '<base href> is honoured when resolving relative URLs',
    fixture: 'base-href.html',
    url: 'https://example.com/page',
    expect: {
      title: 'Base Href Page',
      images: ['https://cdn.example.org/assets/hero-from-base.png'],
      faviconsStartWith: ['https://cdn.example.org/assets/icon-from-base.png'],
    },
    pending: 'plan §3.6 — <base href> is not parsed yet; URLs resolve against the document URL',
  },
];

interface Failure { field: string; expected: unknown; actual: unknown }

function check(actual: ParsedHead, expect: Case['expect']): Failure[] {
  const out: Failure[] = [];
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  if (expect.title !== undefined && actual.title !== expect.title) {
    out.push({ field: 'title', expected: expect.title, actual: actual.title });
  }
  if (expect.description !== undefined && actual.description !== expect.description) {
    out.push({ field: 'description', expected: expect.description, actual: actual.description });
  }
  if (expect.author !== undefined && actual.author !== expect.author) {
    out.push({ field: 'author', expected: expect.author, actual: actual.author });
  }
  if (expect.images !== undefined && !eq(actual.images, expect.images)) {
    out.push({ field: 'images', expected: expect.images, actual: actual.images });
  }
  if (expect.favicons !== undefined && !eq(actual.favicons, expect.favicons)) {
    out.push({ field: 'favicons', expected: expect.favicons, actual: actual.favicons });
  }
  if (expect.faviconsStartWith !== undefined) {
    const head = actual.favicons.slice(0, expect.faviconsStartWith.length);
    if (!eq(head, expect.faviconsStartWith)) {
      out.push({ field: 'favicons[prefix]', expected: expect.faviconsStartWith, actual: head });
    }
  }
  return out;
}

function main(): void {
  let passed = 0;
  let failed = 0;
  let pendingFailed = 0;
  const unexpectedPasses: string[] = [];
  const hardFailures: { name: string; failures: Failure[] }[] = [];

  for (const c of CASES) {
    const html = fs.readFileSync(path.join(FIXTURES, c.fixture), 'utf8');
    let failures: Failure[];
    try {
      failures = check(parseHead(html, c.url), c.expect);
    } catch (e) {
      failures = [{ field: '<threw>', expected: 'no throw', actual: String(e) }];
    }

    if (c.pending) {
      if (failures.length === 0) {
        unexpectedPasses.push(c.name);
        console.log(`UNPEND  ${c.name}\n        now passes — remove the pending marker (${c.pending})`);
      } else {
        pendingFailed++;
        console.log(`pending ${c.name}\n        ${c.pending}`);
      }
      continue;
    }

    if (failures.length === 0) {
      passed++;
      console.log(`ok      ${c.name}`);
    } else {
      failed++;
      hardFailures.push({ name: c.name, failures });
      console.log(`FAIL    ${c.name}`);
      for (const f of failures) {
        console.log(`          ${f.field}`);
        console.log(`            expected: ${JSON.stringify(f.expected)}`);
        console.log(`            actual:   ${JSON.stringify(f.actual)}`);
      }
    }
  }

  console.log(
    `\n${passed} passed, ${failed} failed, ${pendingFailed} pending` +
    (unexpectedPasses.length ? `, ${unexpectedPasses.length} ready to un-pend` : ''),
  );
  process.exit(hardFailures.length > 0 ? 1 : 0);
}

main();
