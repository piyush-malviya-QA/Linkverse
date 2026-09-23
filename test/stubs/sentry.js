// utils/sentry.ts only forwards to Sentry outside __DEV__ (which the shim sets
// true), so these are never called — they exist to keep the import resolvable
// without pulling the real RN SDK into Node.
module.exports = {
  init: () => {}, captureException: () => {}, captureMessage: () => {},
  addBreadcrumb: () => {}, setTag: () => {}, setUser: () => {},
  wrap: (c) => c, withScope: (cb) => cb({ setTag: () => {}, setExtra: () => {} }),
  reactNavigationIntegration: () => ({}), mobileReplayIntegration: () => ({}),
};
