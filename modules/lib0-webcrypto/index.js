// Replaces `lib0/webcrypto` on React Native (wired up in metro.config.js).
//
// lib0's own react-native entry routes through isomorphic-webcrypto, whose
// getRandomValues() throws until an async ensureSecure() call resolves. Yjs
// constructs Y.Doc (-> uuidv4 -> getRandomValues) during module evaluation,
// so the app crashed on launch before ensureSecure could ever finish.
//
// expo-crypto's getRandomValues is synchronous (JSI), so we hand lib0 that
// directly. Note: Hermes has no built-in global.crypto in release builds —
// see utils/polyfills.ts for the global polyfill.
const ExpoCrypto = require('expo-crypto')

module.exports = {
  getRandomValues: (typedArray) => ExpoCrypto.getRandomValues(typedArray),
  get subtle() {
    return global.crypto && global.crypto.subtle
  },
}
