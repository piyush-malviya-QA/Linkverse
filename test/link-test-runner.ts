// Link Processing Test Runner
// Usage: npx tsx test/link-test-runner.ts

import './shim';

import * as path from 'path';
import { parseLinksFromMarkdown } from './parse-links';
import { generateReport, LinkTestResult } from './generate-report';
import { analyzeLink } from '../utils/analyzeLink';

const MARKDOWN_PATH = path.join(__dirname, '..', 'online-platforms-directory.md');
const REPORT_PATH = path.join(__dirname, 'report.html');

// Capture console output per link
function captureConsole<T>(fn: () => Promise<T>): Promise<{ result: T; logs: string }> {
  const logs: string[] = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;

  const capture = (...args: unknown[]) => {
    logs.push(args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' '));
  };

  console.log = capture;
  console.warn = capture;
  console.error = capture;

  return fn().then(result => {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
    return { result, logs: logs.join('\n') };
  }).catch(err => {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
    throw { error: err, logs: logs.join('\n') };
  });
}

function extractStepFromLogs(logs: string): LinkTestResult['steps'] {
  const steps: LinkTestResult['steps'] = {};

  // URL Cleaning
  const cleanInput = logs.match(/\[cleanUrl\] .+? input: (.+)/)?.[1];
  const cleanOutput = logs.match(/\[cleanUrl\] .+?→ (.+)/)?.[1] || logs.match(/\[cleanUrl\] .+? normalized → (.+)/)?.[1];
  const paramsRemoved = logs.match(/\[cleanUrl\] .+? removed (\d+) tracking params/)?.[1];
  if (cleanInput || cleanOutput) {
    steps.urlCleaning = {
      input: cleanInput || '',
      output: cleanOutput || '',
      paramsRemoved: parseInt(paramsRemoved || '0', 10),
    };
  }

  // URL Resolution
  const resolveInput = logs.match(/\[resolveUrl\] .+? input: (.+)/)?.[1];
  const isShortened = logs.match(/\[resolveUrl\] isShortened: (true|false)/)?.[1] === 'true';
  const resolvedUrl = logs.match(/\[resolveUrl\] status: \d+ resolvedUrl: (.+)/)?.[1];
  const statusMatch = logs.match(/\[resolveUrl\] .+? status: (ok|dead|unknown)/);
  const httpStatusMatch = logs.match(/\[resolveUrl\] status: (\d+)/);
  if (resolveInput || resolvedUrl) {
    steps.urlResolution = {
      resolvedUrl: resolvedUrl || resolveInput || '',
      httpStatus: parseInt(httpStatusMatch?.[1] || '0', 10),
      isShortened,
      isAuthGated: logs.includes('isAuthGated: true'),
      status: (statusMatch?.[1] as 'ok' | 'dead' | 'unknown') || 'unknown',
    };
  }

  // oEmbed
  const oEmbedProvider = logs.match(/\[fetchOEmbed\] returned:.*?"provider":"([^"]+)"/)?.[1];
  const oEmbedTitle = logs.match(/\[analyzeLink\] oEmbed .+? provider:.*?\| title: (.+)/)?.[1];
  const oEmbedNull = logs.includes('[fetchOEmbed] returned: null');
  if (oEmbedProvider || oEmbedTitle || oEmbedNull) {
    steps.oEmbed = {
      available: !!oEmbedProvider || !!oEmbedTitle,
      provider: oEmbedProvider,
      title: oEmbedTitle,
    };
  }

  // Metadata
  const metaTitle = logs.match(/\[analyzeLink\] metadata .+? title: (.+?) \| author:/)?.[1];
  const metaAuthor = logs.match(/\[analyzeLink\] metadata .+? title:.*?\| author: ([^ ]+)/)?.[1];
  const metaImages = logs.match(/\[fetchLinkMetadata\] .+?\| images: (\d+)/)?.[1];
  const metaFavicons = logs.match(/\[fetchLinkMetadata\] .+?\| favicons: (\d+)/)?.[1];
  if (metaTitle || metaImages !== undefined) {
    steps.metadata = {
      title: metaTitle || '',
      description: '',
      imagesCount: parseInt(metaImages || '0', 10),
      faviconsCount: parseInt(metaFavicons || '0', 10),
      author: metaAuthor && metaAuthor !== 'undefined' ? metaAuthor : undefined,
    };
  }

  // Platform Detection
  const platformMatch = logs.match(/\[getPlatform\] returned: ({.*?})/);
  if (platformMatch) {
    try {
      const pData = JSON.parse(platformMatch[1]);
      steps.platformDetection = {
        name: pData?.name || null,
        icon: pData?.icon || null,
      };
    } catch {
      steps.platformDetection = { name: null, icon: null };
    }
  }

  // Image Validation
  const imageAccepted = logs.includes('[imageValidator] .+? image URL looks clean');
  const imageRejected = logs.match(/\[imageValidator\] .+? (.+)/)?.[1];
  const fallbackUrl = logs.match(/\[imageValidator\] fallback thumbnail: (.+)/)?.[1];
  const imageUrl = logs.match(/\[imageValidator\] .+? checking: (.+)/)?.[1];
  if (imageAccepted || imageRejected || fallbackUrl) {
    steps.imageValidation = {
      thumbnailAccepted: imageAccepted,
      thumbnailUrl: imageUrl,
      fallbackUrl: fallbackUrl || '',
      rejectionReason: imageRejected,
    };
  }

  return steps;
}

async function main() {
  const categoryFilter = process.argv.includes('--category')
    ? process.argv[process.argv.indexOf('--category') + 1]
    : null;

  console.log('[runner] Starting link processing test...');

  // Parse links
  let links = parseLinksFromMarkdown(MARKDOWN_PATH);
  console.log(`[runner] Parsed ${links.length} links from markdown`);

  if (categoryFilter) {
    links = links.filter(l => l.category.toLowerCase() === categoryFilter.toLowerCase());
    console.log(`[runner] Filtered to "${categoryFilter}" category: ${links.length} links`);
  }

  const results: LinkTestResult[] = [];

  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const startTime = Date.now();

    console.log(`\n[runner] Processing ${i + 1}/${links.length}: ${link.platform} (${link.url})`);

    try {
      const { result, logs } = await captureConsole(() => analyzeLink(link.url));
      const duration = Date.now() - startTime;

      const steps = extractStepFromLogs(logs);

      // Populate final result
      steps.finalResult = {
        title: result.title,
        description: result.description,
        image: result.image,
        favicon: result.favicon,
        domain: result.domain,
        platform: result.platform,
        status: result.status,
        errorDetail: result.errorDetail,
      };

      // When log extraction falls back to 'unknown' but the actual result is ok/dead
      // (e.g. cache hit paths that don't log status), override from the real result.
      if (steps.urlResolution && steps.urlResolution.status === 'unknown' && result.status !== 'unknown') {
        steps.urlResolution.status = result.status;
        steps.urlResolution.httpStatus = 200;
      }

      // For cache hit paths where the new log format provides status but httpStatus
      // extraction regex doesn't match the new format, backfill from the result.
      if (steps.urlResolution && steps.urlResolution.httpStatus === 0 && result.status === 'ok') {
        steps.urlResolution.httpStatus = 200;
      }

      // Fill in steps that log parsing may have missed
      if (!steps.urlCleaning) {
        steps.urlCleaning = {
          input: link.url,
          output: result.cleanedUrl,
          paramsRemoved: 0,
        };
      }
      if (!steps.urlResolution) {
        steps.urlResolution = {
          resolvedUrl: result.resolvedUrl,
          httpStatus: 0,
          isShortened: result.isShortened,
          isAuthGated: result.isAuthGated,
          status: result.status,
        };
      }
      if (!steps.imageValidation) {
        steps.imageValidation = {
          thumbnailAccepted: !!result.image,
          fallbackUrl: result.favicon,
        };
      }

      results.push({
        index: i + 1,
        category: link.category,
        platform: link.platform,
        originalUrl: link.url,
        durationMs: duration,
        steps,
        rawLogs: logs,
      });

      console.log(`[runner] ✓ ${link.platform} — ${result.status} (${duration}ms)`);
    } catch (err: any) {
      const duration = Date.now() - startTime;
      const logs = err.logs || '';
      const errorMsg = err.error instanceof Error ? err.error.message : String(err.error);

      results.push({
        index: i + 1,
        category: link.category,
        platform: link.platform,
        originalUrl: link.url,
        durationMs: duration,
        error: errorMsg,
        steps: extractStepFromLogs(logs),
        rawLogs: logs,
      });

      console.log(`[runner] ✗ ${link.platform} — ERROR: ${errorMsg} (${duration}ms)`);
    }
  }

  // Generate report
  generateReport(results, REPORT_PATH);

  // Summary
  const ok = results.filter(r => r.steps.urlResolution?.status === 'ok').length;
  const dead = results.filter(r => r.steps.urlResolution?.status === 'dead').length;
  const unknown = results.filter(r => r.steps.urlResolution?.status === 'unknown').length;
  const errors = results.filter(r => r.error).length;
  const totalDuration = results.reduce((s, r) => s + r.durationMs, 0);

  console.log('\n[runner] === SUMMARY ===');
  console.log(`[runner] Total: ${results.length}`);
  console.log(`[runner] OK: ${ok}`);
  console.log(`[runner] Dead: ${dead}`);
  console.log(`[runner] Unknown: ${unknown}`);
  console.log(`[runner] Errors: ${errors}`);
  console.log(`[runner] Total time: ${(totalDuration / 1000).toFixed(1)}s`);
  console.log(`[runner] Report: ${REPORT_PATH}`);
}

main().catch(err => {
  console.error('[runner] Fatal error:', err);
  process.exit(1);
});
