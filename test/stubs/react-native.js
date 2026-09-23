// Minimal react-native stand-in for the Node harness. Only the surface the
// link-capture utils actually touch — Platform, and the few globals imported
// transitively. Not a general-purpose mock.
module.exports = {
  Platform: { OS: 'android', select: (map) => map.android ?? map.default },
  NativeModules: {},
  DeviceEventEmitter: { emit: () => {}, addListener: () => ({ remove: () => {} }) },
  LogBox: { ignoreLogs: () => {}, ignoreAllLogs: () => {} },
  AppState: { addEventListener: () => ({ remove: () => {} }), currentState: 'active' },
  Dimensions: { addEventListener: () => ({ remove: () => {} }), get: () => ({ width: 390, height: 844, scale: 3 }) },
  StyleSheet: { create: (x) => x },
  Alert: { alert: () => {} },
  Linking: { openURL: async () => {}, addEventListener: () => ({ remove: () => {} }) },
};
