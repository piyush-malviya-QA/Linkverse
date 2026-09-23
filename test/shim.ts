// Node shim for the link-capture harness. MUST be imported before any app
// module — it patches CommonJS resolution, which only affects later requires.
//
// What this buys us, and what it costs: with expo-modules-core stubbed,
// `requireOptionalNativeModule` returns null, so utils/browserFetch.ts falls to
// its `nodeFetchAdapter` path. Node's fetch DOES implement streaming
// `Response.body`, so maxBytes/stopMarker behave here — unlike on iOS, where
// they silently no-op. Timings and byte counts are therefore a valid
// *relative* baseline run-to-run, but they are not Cronet numbers. Anything
// touching the native module (charset decoding, the stop-marker scan, HTTP
// cache) has to be verified on a device.

(globalThis as { __DEV__?: boolean }).__DEV__ = true;

import * as path from 'path';
import Module from 'module';

const stubs = path.join(__dirname, 'stubs');

const EXACT: Record<string, string> = {
  'react-native': path.join(stubs, 'react-native.js'),
  'expo-modules-core': path.join(stubs, 'expo-modules-core.js'),
  'expo-sqlite': path.join(stubs, 'expo-sqlite.js'),
  'expo-file-system': path.join(stubs, 'expo-file-system.js'),
  'expo-file-system/legacy': path.join(stubs, 'expo-file-system.js'),
  'expo-crypto': path.join(stubs, 'expo-crypto.js'),
  '@react-native-async-storage/async-storage': path.join(stubs, 'async-storage.js'),
  '@sentry/react-native': path.join(stubs, 'sentry.js'),
};

// Prefixes catch deep imports like `react-native/Libraries/...`.
const PREFIXES: [string, string][] = [
  ['react-native/', EXACT['react-native']],
  ['expo-modules-core/', EXACT['expo-modules-core']],
  ['expo-sqlite/', EXACT['expo-sqlite']],
  ['@sentry/react-native/', EXACT['@sentry/react-native']],
];

type Resolver = (this: unknown, request: string, parent: unknown, isMain: boolean, options: unknown) => string;
const ModuleInternals = Module as unknown as { _resolveFilename: Resolver };
const originalResolve = ModuleInternals._resolveFilename;

ModuleInternals._resolveFilename = function (this: unknown, request, parent, isMain, options) {
  if (EXACT[request]) return EXACT[request];
  for (const [prefix, target] of PREFIXES) {
    if (request.startsWith(prefix)) return target;
  }
  // `import i18n from '../locales'` resolves to a directory of .ts files that
  // pull in expo-localization; swap the whole package for a key-echoing stub.
  if (request === '../locales' || request === '../../locales' || /(^|\/)locales$/.test(request)) {
    return path.join(stubs, 'locales.js');
  }
  return originalResolve.call(this, request, parent, isMain, options);
} as Resolver;
