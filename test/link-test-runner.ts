// Live corpus harness - timing, bytes and loose accuracy over real URLs.
//
//   npx tsx test/link-test-runner.ts                  run, write a report
//   npx tsx test/link-test-runner.ts --compare <file> diff against a baseline
//   npx tsx test/link-test-runner.ts --only youtube   filter by id substring
//   npx tsx test/link-test-runner.ts --concurrency 4
//
// IMPORTANT - what this does and does not measure. The shim makes
// `requireOptionalNativeModule` return null, so browserFetch falls to its
// nodeFetchAdapter. These numbers come from Node's fetch, NOT from Cronet:
// a valid relative baseline for JS-level changes (races, caching, retry
// policy, parse cost), but they say nothing about the native module. Charset
// decoding, the stop-marker scan and the HTTP cache must be verified on a
// device.

import './shim';

import * as fs from 'fs';
import * as path from 'path';
import { setPerfEnabled, withTrace, type Trace } from '../utils/perf';
import { analyzeLink } from '../utils/analyzeLink';
import { CORPUS, type CorpusEntry } from './corpus';

const REPORT_DIR = path.join(__dirname, 'reports');
const FALLBACK_TITLE_KEY = 'notifications.fallbackTitle';

// Classic mojibake: UTF-8 bytes decoded as Latin-1 land in these ranges, plus
// the replacement character itself. Written with escapes so the source file
// stays pure ASCII.
const MOJIBAKE_RE = /[\u00C3\u00C2][\u0080-\u00BF]|\u00E2\u0080|\uFFFD/;

interface Result {
  id: string;
  url: string;
  exercises: string;
  mode: CorpusEntry['mode'];
  ok: boolean;
  /** False when another trace was open, so spans/timings were not captured. */
  traced: boolean;
  violations: string[];
  durationMs: number;
  requestCount: number;
  /** Decoded body chars, not wire bytes - see perf.ts. */
  decodedChars: number;
  spans: { name: string; durationMs: number; error?: string }[];
  notes: Record<string, string | number | boolean>;
  title: string;
  description: string;
  image?: string;
  favicon: string;
  domain: string;
  status: string;
  errorDetail?: string;
  resolvedUrl: string;
  threw?: string;
}

function checkExpectations(e: CorpusEntry, r: Omit<Result, 'ok' | 'violations' | 'traced'>): string[] {
  const v: string[] = [];
  const x = e.expect;
  if (!x) return v;

  if (x.realTitle && (!r.title || r.title === FALLBACK_TITLE_KEY)) {
    v.push(`expected a real title, got ${JSON.stringify(r.title)}`);
  }
  if (x.hasImage && !r.image) v.push('expected an image, got none');
  if (x.hasDescription && !r.description) v.push('expected a description, got none');
  if (x.status && r.status !== x.status) v.push(`expected status ${x.status}, got ${r.status}`);
  if (x.resolvesToOneOf && !x.resolvesToOneOf.some((p) => r.resolvedUrl.startsWith(p))) {
    v.push(`expected resolvedUrl to start with one of ${JSON.stringify(x.resolvesToOneOf)}, got ${r.resolvedUrl}`);
  }
  if (x.cleanEncoding && MOJIBAKE_RE.test(`${r.title} ${r.description}`)) {
    v.push(`title/description contain mojibake or U+FFFD: ${JSON.stringify(r.title.slice(0, 80))}`);
  }
  return v;
}

async function runOne(entry: CorpusEntry): Promise<Result> {
  const base = {
    id: entry.id, url: entry.url, exercises: entry.exercises, mode: entry.mode,
    durationMs: 0, requestCount: 0, decodedChars: 0,
    spans: [] as Result['spans'], notes: {} as Result['notes'],
    title: '', description: '', image: undefined as string | undefined,
    favicon: '', domain: '', status: 'unknown',
    errorDetail: undefined as string | undefined, resolvedUrl: '',
  };

  try {
    const { result, trace } = await withTrace(entry.id, () => analyzeLink(entry.url));
    const t: Trace | null = trace;
    const filled = {
      ...base,
      durationMs: t?.durationMs ?? 0,
      requestCount: t?.requestCount ?? 0,
      decodedChars: t?.decodedChars ?? 0,
      spans: (t?.spans ?? []).map((s) => ({
        name: s.name, durationMs: Math.round(s.durationMs), error: s.error,
      })),
      notes: t?.notes ?? {},
      title: result.title,
      description: result.description,
      image: result.image,
      favicon: result.favicon,
      domain: result.domain,
      status: result.status,
      errorDetail: result.errorDetail,
      resolvedUrl: result.resolvedUrl,
    };
    const violations = checkExpectations(entry, filled);
    return { ...filled, traced: t !== null, ok: violations.length === 0, violations };
  } catch (e) {
    // analyzeLink is meant to classify failures, not throw. If it throws, that
    // is itself the finding.
    return {
      ...base, traced: false, ok: false,
      violations: ['analyzeLink threw instead of classifying the failure'],
      threw: e instanceof Error ? `${e.name}: ${e.message}` : String(e),
    };
  }
}

async function runAll(entries: CorpusEntry[], concurrency: number): Promise<Result[]> {
  const out: Result[] = new Array(entries.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, entries.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= entries.length) return;
      out[i] = await runOne(entries[i]);
      const r = out[i];
      const mark = r.ok ? 'ok    ' : r.mode === 'assert' ? 'FAIL  ' : 'warn  ';
      const timing = r.traced ? `${String(Math.round(r.durationMs)).padStart(6)}ms` : '  untraced';
      process.stdout.write(
        `${mark}${r.id.padEnd(26)} ${timing}  ` +
        `${String(r.requestCount).padStart(2)}req  ${(r.decodedChars / 1024).toFixed(1).padStart(7)}Kc  ` +
        `${r.status.padEnd(7)} ${JSON.stringify(r.title).slice(0, 60)}\n`,
      );
      for (const v of r.violations) process.stdout.write(`        ${v}\n`);
    }
  });
  await Promise.all(workers);
  return out;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  // Nearest-rank: with a ~30-entry corpus, interpolation implies precision we lack.
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function summarize(results: Result[]) {
  const traced = results.filter((r) => r.traced);
  const durations = traced.map((r) => r.durationMs);
  return {
    count: results.length,
    tracedCount: traced.length,
    p50Ms: Math.round(percentile(durations, 50)),
    p95Ms: Math.round(percentile(durations, 95)),
    totalRequests: traced.reduce((s, r) => s + r.requestCount, 0),
    totalKChars: +(traced.reduce((s, r) => s + r.decodedChars, 0) / 1024).toFixed(1),
    assertFailures: results.filter((r) => !r.ok && r.mode === 'assert').length,
    observeWarnings: results.filter((r) => !r.ok && r.mode === 'observe').length,
    blindRetries: results.filter((r) => r.notes['html.retried'] === true).length,
    htmlparser2Fallbacks: results.filter((r) => r.notes['parse.path'] === 'htmlparser2').length,
  };
}

function compare(baselinePath: string, current: Result[]): void {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8')) as { results: Result[] };
  const byId = new Map(baseline.results.map((r) => [r.id, r]));
  console.log(`\n=== diff vs ${path.basename(baselinePath)} ===`);
  for (const r of current) {
    const b = byId.get(r.id);
    if (!b) { console.log(`${r.id.padEnd(26)} new entry`); continue; }
    const dMs = Math.round(r.durationMs - b.durationMs);
    const dReq = r.requestCount - b.requestCount;
    const dKc = +((r.decodedChars - b.decodedChars) / 1024).toFixed(1);
    const titleChanged = r.title !== b.title;
    if (dMs === 0 && dReq === 0 && dKc === 0 && !titleChanged) continue;
    console.log(
      `${r.id.padEnd(26)} ${String(dMs).padStart(8)}ms ${String(dReq).padStart(5)}req ${String(dKc).padStart(9)}Kc` +
      (titleChanged ? `\n    TITLE: ${JSON.stringify(b.title)} -> ${JSON.stringify(r.title)}` : ''),
    );
  }
  const a = summarize(baseline.results);
  const c = summarize(current);
  console.log(
    `\np50 ${a.p50Ms} -> ${c.p50Ms}ms   p95 ${a.p95Ms} -> ${c.p95Ms}ms   ` +
    `requests ${a.totalRequests} -> ${c.totalRequests}   decoded ${a.totalKChars} -> ${c.totalKChars}K chars`,
  );
}

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

async function main(): Promise<void> {
  setPerfEnabled(true);

  const only = arg('--only');
  const concurrency = Number(arg('--concurrency') ?? 1);
  const baseline = arg('--compare');
  const entries = only ? CORPUS.filter((e) => e.id.includes(only)) : CORPUS;

  if (entries.length === 0) {
    console.error(`no corpus entries match --only ${only}`);
    process.exit(2);
  }

  if (concurrency > 1) {
    console.warn(
      `WARNING: concurrency ${concurrency} > 1. Overlapping analyses cannot be attributed to a\n` +
      `         trace (no AsyncLocalStorage in the shared perf module), so most entries will be\n` +
      `         reported untraced, and the ones that are traced contend for bandwidth. Use\n` +
      `         concurrency 1 for any run you intend to compare against a baseline.\n`,
    );
  }
  console.log(`Running ${entries.length} entries, concurrency ${concurrency}\n`);
  const started = Date.now();
  const results = await runAll(entries, concurrency);
  const summary = summarize(results);

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(REPORT_DIR, `run-${stamp}.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ startedAt: new Date(started).toISOString(), summary, results }, null, 2),
  );

  console.log(
    `\np50 ${summary.p50Ms}ms   p95 ${summary.p95Ms}ms   ` +
    `${summary.totalRequests} requests   ${summary.totalKChars}K chars decoded   ` +
    `(${summary.tracedCount}/${summary.count} traced)   ` +
    `${summary.blindRetries} blind retries   ${summary.htmlparser2Fallbacks} htmlparser2 fallbacks`,
  );
  console.log(`${summary.assertFailures} assert failures, ${summary.observeWarnings} observe warnings`);
  console.log(`report: ${reportPath}`);

  if (baseline) compare(baseline, results);

  process.exit(summary.assertFailures > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('[runner] fatal:', e);
  process.exit(2);
});
