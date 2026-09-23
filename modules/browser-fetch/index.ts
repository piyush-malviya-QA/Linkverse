export interface BrowserFetchNativeOptions {
  url: string;
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  stopMarker?: string;
  followRedirects?: boolean;
}

export interface BrowserFetchNativeResult {
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
  negotiatedProtocol: string;
  /** The charset `body` was actually decoded with (e.g. "UTF-8",
   * "windows-1252", "Shift_JIS") — resolved from the response's
   * Content-Type header, then a <meta charset> sniff, defaulting to UTF-8.
   * Optional: only the Android module (Kotlin) resolves this today; iOS has
   * no browser-fetch implementation yet (plan §7, "Not worth doing"). */
  charset?: string;
}

interface BrowserFetchType {
  fetch(opts: BrowserFetchNativeOptions): Promise<BrowserFetchNativeResult>;
  preConnect(url: string): Promise<void>;
  /** Android only (Kotlin). Touches the lazily-built Cronet engine off the
   * JS thread so its construction cost lands at startup instead of in front
   * of the first real fetch. Optional because iOS has no browser-fetch
   * module yet. */
  warmUp?(): Promise<void>;
}

// Load the native module defensively. In a real RN runtime (dev client or
// production build) this resolves to the Kotlin/Swift module. In a Node test
// harness (test/shim.ts) the dependency chain inside expo-modules-core can
// throw — we swallow that and let `browserFetch.ts` fall back to platform fetch.
let BrowserFetch: BrowserFetchType | null = null;
try {
  // Use eval-require so bundlers don't trip over conditional load semantics.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const core = require('expo-modules-core') as {
    requireOptionalNativeModule?: <T>(name: string) => T | null;
  };
  if (typeof core.requireOptionalNativeModule === 'function') {
    BrowserFetch = core.requireOptionalNativeModule<BrowserFetchType>('BrowserFetch');
  }
} catch {
  BrowserFetch = null;
}

export default BrowserFetch;
