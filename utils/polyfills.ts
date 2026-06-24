// Polyfills for React Native
import { LogBox } from 'react-native';
import 'react-native-url-polyfill/auto';
import * as ExpoCrypto from 'expo-crypto';

// Hermes has no global.crypto in release builds. Provide a minimal shim
// exposing getRandomValues (used by utils/idGenerator.ts for secure IDs).
if (typeof globalThis.crypto === 'undefined') {
  (globalThis as any).crypto = {};
}
if (typeof globalThis.crypto.getRandomValues === 'undefined') {
  (globalThis.crypto as any).getRandomValues = (array: ArrayBufferView) =>
    ExpoCrypto.getRandomValues(array as any);
}

// Suppress NativeEventEmitter warnings
LogBox.ignoreLogs([
  'new NativeEventEmitter',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `addListener` method',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `removeListeners` method',
]);

// Polyfill for structuredClone
if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone = (obj: any) => {
    return JSON.parse(JSON.stringify(obj));
  };
}

// Patch Response constructor to handle status 0 (from Response.error() or network failures)
// Hermes throws RangeError when status is 0, which is outside [200, 599]
// This protects linkPreview.ts and oEmbed.ts which still use fetch
if (typeof globalThis.Response !== 'undefined') {
  const OriginalResponse = globalThis.Response;
  globalThis.Response = function (body?: BodyInit | null, init?: ResponseInit) {
    const safeInit = init ?? {};
    if (safeInit.status === 0 || safeInit.status === undefined) {
      safeInit.status = 200;
    }
    return new OriginalResponse(body, safeInit);
  } as unknown as typeof Response;
  globalThis.Response.prototype = OriginalResponse.prototype;
  globalThis.Response.error = OriginalResponse.error;
  globalThis.Response.redirect = OriginalResponse.redirect;
  globalThis.Response.json = OriginalResponse.json;
}