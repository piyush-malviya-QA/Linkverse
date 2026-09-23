import { Platform } from 'react-native';
import BrowserFetchNative, {
  BrowserFetchNativeOptions,
  BrowserFetchNativeResult,
} from '../modules/browser-fetch';
import {
  getNextChromeAndroid,
  getNextSafariIOS,
  getNavigationHeaders,
} from './userAgentManager';
import { assertSafeUrl, UnsafeUrlError } from './urlSafety';
import { recordRequest } from './perf';
import { log } from './sentry';

export interface BrowserFetchOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  stopMarker?: string;
  followRedirects?: boolean;
}

export type BrowserFetchResult = BrowserFetchNativeResult;

/**
 * Pick a UA that matches the TLS fingerprint of the platform we'll dispatch
 * through. Coherence rule: never send a Chrome-Android UA over a Safari-iOS
 * fingerprint, and vice versa — the (UA, JA3) pair is itself bot-detection
 * input.
 */
export function pickCoherentUA(): string {
  if (Platform.OS === 'ios') return getNextSafariIOS();
  // Default to Chrome-Android: that's the only TLS fingerprint we ship today.
  return getNextChromeAndroid();
}

/** Convenience: navigation headers paired with a coherent UA. */
export function getCoherentNavigationHeaders(
  additional: Record<string, string> = {},
): Record<string, string> {
  return getNavigationHeaders(pickCoherentUA(), additional);
}

const NATIVE_AVAILABLE = !!(BrowserFetchNative && typeof BrowserFetchNative.fetch === 'function');

/**
 * HTTP fetch with a real-browser TLS fingerprint.
 *
 *  - Android: Cronet (Chromium's network stack — real Chrome JA3/JA4).
 *  - iOS:     same module, backed by curl-impersonate (when ios target is added).
 *  - Node/test harness: falls back to platform `fetch`. TLS won't match a
 *    browser, but the test runner only exercises parsing logic.
 */
export async function browserFetch(
  url: string,
  opts: BrowserFetchOptions = {},
): Promise<BrowserFetchResult> {
  const safety = assertSafeUrl(url);
  if (!safety.ok) {
    throw new UnsafeUrlError(safety.reason, url);
  }
  if (NATIVE_AVAILABLE && BrowserFetchNative) {
    const nativeOpts: BrowserFetchNativeOptions = {
      url,
      method: opts.method ?? 'GET',
      headers: opts.headers,
      timeoutMs: opts.timeoutMs,
      maxBytes: opts.maxBytes,
      stopMarker: opts.stopMarker,
      followRedirects: opts.followRedirects ?? true,
    };
    const result = await BrowserFetchNative.fetch(nativeOpts);
    recordRequest(result.body.length);
    log('[browserFetch] protocol:', result.negotiatedProtocol, 'url:', url);
    return result;
  }
  return nodeFetchAdapter(url, opts);
}

/** Fire-and-forget: warms DNS+TCP+TLS for a URL during the debounce window. */
export function preConnect(url: string): void {
  if (!assertSafeUrl(url).ok) return;
  if (NATIVE_AVAILABLE && BrowserFetchNative && typeof BrowserFetchNative.preConnect === 'function') {
    BrowserFetchNative.preConnect(url).catch(() => {});
  }
  // Node/test fallback: no-op
}

/** Fire-and-forget: touches the lazily-built Cronet engine so its
 * construction cost is paid at app/share-activity startup instead of in
 * front of the first real save. Safe to call multiple times — the engine is
 * `by lazy` on the native side, so every call after the first is a no-op. */
export function warmUpFetchEngine(): void {
  if (NATIVE_AVAILABLE && BrowserFetchNative && typeof BrowserFetchNative.warmUp === 'function') {
    BrowserFetchNative.warmUp().catch(() => {});
  }
  // Node/test fallback, and iOS (no module yet): no-op
}

// ── Node / fallback adapter ─────────────────────────────────────────────────
// Used when the native module isn't loaded: test harness (Node), Expo Go
// without the dev client, or platforms we haven't shipped a binary for. The
// shape matches the native return so callers don't branch.

async function nodeFetchAdapter(
  url: string,
  opts: BrowserFetchOptions,
): Promise<BrowserFetchResult> {
  const controller = new AbortController();
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxBytes = opts.maxBytes ?? 256 * 1024;
  const stopMarker = opts.stopMarker;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: opts.headers,
      redirect: opts.followRedirects === false ? 'manual' : 'follow',
      signal: controller.signal,
    });

    const respHeaders: Record<string, string> = {};
    response.headers.forEach((v, k) => { respHeaders[k] = v; });

    let body = '';
    const reader = response.body?.getReader();
    if (!reader) {
      body = await response.text();
      if (body.length > maxBytes) body = body.substring(0, maxBytes);
    } else {
      const decoder = new TextDecoder();
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        body += chunk;
        total += chunk.length;
        if (stopMarker && body.includes(stopMarker)) {
          controller.abort();
          break;
        }
        if (total >= maxBytes) {
          controller.abort();
          break;
        }
      }
      try { reader.releaseLock(); } catch { /* already aborted */ }
    }

    recordRequest(body.length);
    return {
      status: response.status,
      finalUrl: response.url || url,
      headers: respHeaders,
      body,
      negotiatedProtocol: '',
      // TextDecoder above always decodes as UTF-8 — this adapter is Node/test
      // only (see the module doc comment), so it never sees the charset bug
      // the native Kotlin path fixes.
      charset: 'UTF-8',
    };
  } finally {
    clearTimeout(timer);
  }
}
