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
}

interface BrowserFetchType {
  fetch(opts: BrowserFetchNativeOptions): Promise<BrowserFetchNativeResult>;
  preConnect(url: string): Promise<void>;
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
