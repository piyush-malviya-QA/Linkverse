// `requireOptionalNativeModule` returning null is what pushes browserFetch onto
// its nodeFetchAdapter path. That is the point: the harness exercises the
// parsing/merging logic, NOT Cronet. Bytes and timings here are Node's, so
// treat them as a relative baseline across runs, never as device numbers.
module.exports = {
  requireNativeModule: () => ({}),
  requireOptionalNativeModule: () => null,
  EventEmitter: class EventEmitter {},
  NativeModule: class NativeModule {},
};
