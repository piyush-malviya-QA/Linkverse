// Shim for running LinkVerse utility modules in Node.js
// Must be imported BEFORE any app utility imports.

(globalThis as any).__DEV__ = true;
(globalThis as any).expo = { EventEmitter: class EventEmitter {}, modules: {} };

import * as fs from 'fs';
import * as path from 'path';

const shimDir = path.dirname(__filename);

// ── 1. Write fake react-native module ───────────────────────────────────────

const rnFakePath = path.join(shimDir, 'shim-react-native-fake.js');
fs.writeFileSync(rnFakePath, `
module.exports = {
  Platform: { OS: 'android', select: (map) => map.android ?? map.default },
  NativeModules: {},
  LogBox: { ignoreLogs: () => {}, ignoreAllLogs: () => {} },
  AppState: { addEventListener: () => ({ remove: () => {} }), currentState: 'active' },
  Dimensions: { addEventListener: () => ({ remove: () => {} }), get: () => ({ width: 390, height: 844, scale: 3 }) },
  StyleSheet: { create: (x) => x },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  FlatList: 'FlatList',
  Image: 'Image',
  Alert: { alert: () => {} },
  Keyboard: { addListener: () => ({ remove: () => {} }) },
  Linking: { openURL: async () => {}, addEventListener: () => ({ remove: () => {} }) },
  Animated: { Value: class {}, timing: () => ({ start: () => {} }), spring: () => ({ start: () => {} }) },
  Easing: { linear: () => 0, ease: () => 0 },
  useWindowDimensions: () => ({ width: 390, height: 844, scale: 3 }),
};
`);

// ── 2. Write fake expo-modules-core module ──────────────────────────────────

const expoCoreFakePath = path.join(shimDir, 'shim-expo-modules-core-fake.js');
fs.writeFileSync(expoCoreFakePath, `
const EventEmitter = globalThis.expo.EventEmitter;
function requireNativeModule(moduleName) {
  return {};
}
function requireOptionalNativeModule(moduleName) {
  return null;
}
module.exports = { requireNativeModule, requireOptionalNativeModule, EventEmitter };
`);

// ── 3. Write fake expo-sqlite module ─────────────────────────────────────────

const sqliteFakePath = path.join(shimDir, 'shim-expo-sqlite-fake.js');
fs.writeFileSync(sqliteFakePath, `
const storage = new Map();
let nextId = 1;
function makeDb() {
  return {
    execAsync: async (sql) => {},
    runAsync: async (sql, params) => ({ changes: 1, lastInsertRowId: nextId++ }),
    getFirstAsync: async (sql, params) => null,
    getAllAsync: async (sql, params) => [],
    withTransactionAsync: async (cb) => { await cb(); },
  };
}
module.exports = { openDatabaseAsync: async (name) => makeDb() };
`);

// ── 4. Write fake expo-file-system module ────────────────────────────────────

const fileSystemFakePath = path.join(shimDir, 'shim-expo-file-system-fake.js');
fs.writeFileSync(fileSystemFakePath, `
module.exports = { documentDirectory: '/tmp/', cacheDirectory: '/tmp/', readAsStringAsync: async () => '', writeAsStringAsync: async () => {}, deleteAsync: async () => {}, getInfoAsync: async () => ({ exists: false }) };
`);

// ── 5. Write fake async-storage module ──────────────────────────────────────

const storageFakePath = path.join(shimDir, 'shim-async-storage-fake.js');
fs.writeFileSync(storageFakePath, `
const storageData = {};
module.exports = {
  getItem: async (key) => storageData[key] ?? null,
  setItem: async (key, value) => { storageData[key] = value; },
  removeItem: async (key) => { delete storageData[key]; },
  getAllKeys: async () => Object.keys(storageData),
  multiGet: async (keys) => keys.map(k => [k, storageData[k] ?? null]),
  multiSet: async (pairs) => pairs.forEach(([k, v]) => { storageData[k] = v; }),
  clear: async () => { Object.keys(storageData).forEach(k => delete storageData[k]); },
};
`);

// ── 6. Register module resolution mocks ─────────────────────────────────────

const Module = require('module');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request: string, parent: any, isMain: boolean, options: any) {
  if (request === 'react-native' || request.startsWith('react-native/')) {
    return rnFakePath;
  }
  if (request === 'expo-modules-core' || request.startsWith('expo-modules-core/')) {
    return expoCoreFakePath;
  }
  if (request === 'expo-sqlite' || request.startsWith('expo-sqlite/')) {
    return sqliteFakePath;
  }
  if (request === 'expo-file-system' || request.startsWith('expo-file-system/')) {
    return fileSystemFakePath;
  }
  if (request === '@react-native-async-storage/async-storage') {
    return storageFakePath;
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

// ── 4. Minimal i18n stub ────────────────────────────────────────────────────

const i18nStub = {
  t: (key: string, params?: Record<string, unknown>) => {
    let result = key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        result = result.replace(`{{${k}}}`, String(v));
      }
    }
    return result;
  },
  use: () => i18nStub,
  init: async () => {},
  changeLanguage: async () => {},
  language: 'en',
};

// Intercept require for locales
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === '../locales' || id.endsWith('/locales') || id.endsWith('/locales/index')) {
    return i18nStub;
  }
  return originalRequire.apply(this, arguments as unknown as [string]);
};

export { i18nStub as i18n };
