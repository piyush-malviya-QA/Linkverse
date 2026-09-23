// Replay harness: re-runs analyzeLink() against links from a real Linkverse
// export and diffs the fresh result against what was actually saved.
//
//   npx tsx test/replay-export.ts <export.json>
//   npx tsx test/replay-export.ts <export.json> --domain threads.com
//   npx tsx test/replay-export.ts <export.json> --limit 20
//   npx tsx test/replay-export.ts <export.json> --concurrency 2
//
// Why this exists over the synthetic corpus: real saved links are ground
// truth for a specific user's actual usage, not a guess at representative
// URLs. A large single-domain cluster (Threads, YouTube, ...) is exactly the
// case the synthetic corpus can't reproduce - and re-fetching known-good
// URLs turns "does extraction still work" into a concrete diff instead of a
// one-off eyeball check.
//
// CAUTION: this makes one real request per unique URL, sequentially by
// default. A large cluster of identical-domain requests in a short window
// (e.g. 122 Threads posts) is exactly the shape a bot-detection system
// looks for - use --domain and --limit to sample rather than hammering one
// host with the full set on a first run.

import './shim';

import * as fs from 'fs';
import * as path from 'path';
import { setPerfEnabled, withTrace } from '../utils/perf';
import { analyzeLink } from '../utils/analyzeLink';

const REPORT_DIR = path.join(__dirname, 'reports');
// Classic mojibake bigrams, written as escapes so the source stays ASCII.
const MOJIBAKE_RE = /[ÃÂ][-¿]|â|�/;

interface ExportLink {
  id: string;
  url: string;
  originalUrl?: string;
  status?: string;
  title?: string;
  description?: string;
  domain?: string;
  image?: string;
  favicon?: string;
}

interface ExportFile {
  links: ExportLink[];
}

interface ReplayResult {
  url: string;
  domain: string;
  before: { title: string; description: string; image?: string; status: string };
  after: { title: string; description: string; image?: string; status: string };
  durationMs: number;
  flags: string[];
  threw?: string;
}

function looksLikeMojibake(s: string): boolean {
  return MOJIBAKE_RE.test(s);
}

function isFallbackTitle(title: string): boolean {
  return !title || title === 'notifications.fallbackTitle' || title === 'Link';
}

function diff(
  before: ExportLink,
  after: { title: string; description: string; image?: string; status: string },
): string[] {
  const flags: string[] = [];
  const beforeTitle = before.title ?? '';
  const beforeHadRealTitle = !isFallbackTitle(beforeTitle);
  const afterHasRealTitle = !isFallbackTitle(after.title);

  if (beforeHadRealTitle && !afterHasRealTitle) {
    flags.push('TITLE_REGRESSED (had a real title before, fallback now)');
  }
  if (!beforeHadRealTitle && afterHasRealTitle) {
    flags.push('title_improved (was fallback before, real title now)');
  }
  if (beforeHadRealTitle && afterHasRealTitle && beforeTitle !== after.title) {
    flags.push(`title_changed: ${JSON.stringify(beforeTitle)} -> ${JSON.stringify(after.title)}`);
  }
  if (looksLikeMojibake(after.title) || looksLikeMojibake(after.description)) {
    flags.push('MOJIBAKE (fresh extraction contains replacement/garbled bytes)');
  }
  if (looksLikeMojibake(beforeTitle)) {
    flags.push('mojibake_in_saved_data (the ALREADY-SAVED record has garbled text)');
  }
  if (before.image && !after.image) {
    flags.push('IMAGE_LOST');
  }
  if (!before.image && after.image) {
    flags.push('image_gained');
  }
  if (before.status === 'ok' && after.status !== 'ok') {
    flags.push(`STATUS_REGRESSED: ok -> ${after.status}`);
  }
  if (before.status && before.status !== 'ok' && after.status === 'ok') {
    flags.push(`status_recovered: ${before.status} -> ok`);
  }
  return flags;
}

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

function loadLinks(filePath: string): ExportLink[] {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as ExportFile | ExportLink[];
  const links = Array.isArray(raw) ? raw : raw.links;
  if (!Array.isArray(links)) {
    throw new Error(`could not find a "links" array in ${filePath}`);
  }
  return links;
}

async function main(): Promise<void> {
  const filePath = process.argv[2];
  if (!filePath || filePath.startsWith('--')) {
    console.error('usage: npx tsx test/replay-export.ts <export.json> [--domain d] [--limit n] [--concurrency n]');
    process.exit(2);
  }

  setPerfEnabled(true);

  const domainFilter = arg('--domain');
  const limit = Number(arg('--limit') ?? Infinity);
  const concurrency = Number(arg('--concurrency') ?? 1);

  let links = loadLinks(filePath);
  console.log(`Loaded ${links.length} links from ${filePath}`);

  // Dedupe by URL - an export can legitimately contain the same URL twice
  // (re-saved after edit), and re-testing it twice wastes a request for no
  // new signal.
  const seen = new Set<string>();
  links = links.filter((l) => {
    if (!l.url || seen.has(l.url)) return false;
    seen.add(l.url);
    return true;
  });

  if (domainFilter) {
    links = links.filter((l) => l.domain === domainFilter);
    console.log(`Filtered to domain "${domainFilter}": ${links.length} links`);
  }
  if (Number.isFinite(limit)) {
    links = links.slice(0, limit);
  }

  console.log(`Replaying ${links.length} unique links, concurrency ${concurrency}\n`);
  if (concurrency === 1) {
    const domains = new Set(links.map((l) => l.domain));
    if (domains.size <= 2 && links.length > 30) {
      console.log(
        `NOTE: ${links.length} requests to ${domains.size} domain(s) in sequence. If a provider starts\n` +
        `      bot-blocking partway through, later entries in the same run will show it, not just\n` +
        `      this one - that itself is useful signal, but consider --limit for a first pass.\n`,
      );
    }
  }

  const results: ReplayResult[] = new Array(links.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, links.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= links.length) return;
      const link = links[i];
      const before = {
        title: link.title ?? '',
        description: link.description ?? '',
        image: link.image,
        status: link.status ?? 'unknown',
      };
      try {
        // originalUrl (pre-redirect) is the more honest re-test when present -
        // it exercises the same resolution path the original save did, rather
        // than skipping straight to an already-resolved URL.
        const { result, trace } = await withTrace(link.id, () => analyzeLink(link.originalUrl || link.url));
        const after = {
          title: result.title,
          description: result.description,
          image: result.image,
          status: result.status,
        };
        const flags = diff(link, after);
        results[i] = {
          url: link.url, domain: link.domain ?? '', before, after,
          durationMs: trace?.durationMs ?? 0, flags,
        };
      } catch (e) {
        results[i] = {
          url: link.url, domain: link.domain ?? '', before,
          after: { title: '', description: '', status: 'unknown' },
          durationMs: 0, flags: ['THREW'],
          threw: e instanceof Error ? `${e.name}: ${e.message}` : String(e),
        };
      }
      const r = results[i];
      const severe = r.flags.some((f) => /^[A-Z_]+(:|\s|$)/.test(f));
      const mark = r.threw ? 'ERR ' : severe ? 'FLAG' : r.flags.length ? 'note' : 'ok  ';
      process.stdout.write(
        `${mark}  [${i + 1}/${links.length}]  ${r.domain.padEnd(20)} ${(Math.round(r.durationMs) + 'ms').padStart(7)}  ` +
        `${JSON.stringify(r.after.title || r.threw || '').slice(0, 70)}\n`,
      );
      for (const f of r.flags) process.stdout.write(`         ${f}\n`);
    }
  });
  await Promise.all(workers);

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(REPORT_DIR, `replay-${stamp}.json`);
  fs.writeFileSync(reportPath, JSON.stringify({ source: filePath, count: results.length, results }, null, 2));

  const byFlag = new Map<string, number>();
  for (const r of results) {
    for (const f of r.flags) {
      const key = f.split(':')[0].split(' (')[0];
      byFlag.set(key, (byFlag.get(key) ?? 0) + 1);
    }
  }
  const threw = results.filter((r) => r.threw).length;
  const clean = results.filter((r) => r.flags.length === 0 && !r.threw).length;

  console.log(`\n=== summary: ${results.length} replayed ===`);
  console.log(`clean (no diff): ${clean}`);
  console.log(`threw: ${threw}`);
  for (const [flag, count] of [...byFlag.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`${flag}: ${count}`);
  }
  console.log(`\nreport: ${reportPath}`);
}

main().catch((e) => {
  console.error('[replay] fatal:', e);
  process.exit(2);
});
