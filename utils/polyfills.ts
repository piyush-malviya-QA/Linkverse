// Polyfills for React Native
import { LogBox } from 'react-native';
import 'react-native-url-polyfill/auto';
import * as ExpoCrypto from 'expo-crypto';

// Hermes has no global.crypto in release builds. expo-crypto's
// getRandomValues is synchronous, which Yjs/lib0 require at module load.
// Note: this does NOT provide crypto.subtle — utils/yjs/crypto.ts uses
// expo-crypto's native AES-GCM and its own HKDF instead of depending on it.
if (typeof global.crypto === 'undefined') {
  (global as any).crypto = {};
}
if (typeof global.crypto.getRandomValues === 'undefined') {
  (global.crypto as any).getRandomValues = (array: ArrayBufferView) =>
    ExpoCrypto.getRandomValues(array as any);
}
if (typeof global.crypto.randomUUID === 'undefined') {
  (global.crypto as any).randomUUID = () => ExpoCrypto.randomUUID();
}

// Suppress NativeEventEmitter warnings
LogBox.ignoreLogs([
  'new NativeEventEmitter',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `addListener` method',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `removeListeners` method',
]);

// Polyfill for structuredClone
if (typeof global.structuredClone === 'undefined') {
  global.structuredClone = (obj: any) => {
    return JSON.parse(JSON.stringify(obj));
  };
}

// Patch Response constructor to handle status 0 (from Response.error() or network failures)
// Hermes throws RangeError when status is 0, which is outside [200, 599]
// This protects linkPreview.ts and oEmbed.ts which still use fetch
if (typeof global.Response !== 'undefined') {
  const OriginalResponse = global.Response;
  global.Response = function (body?: BodyInit | null, init?: ResponseInit) {
    const safeInit = init ?? {};
    if (safeInit.status === 0 || safeInit.status === undefined) {
      safeInit.status = 200;
    }
    return new OriginalResponse(body, safeInit);
  } as unknown as typeof Response;
  global.Response.prototype = OriginalResponse.prototype;
  global.Response.error = OriginalResponse.error;
  global.Response.redirect = OriginalResponse.redirect;
  global.Response.json = OriginalResponse.json;
}