import * as Sentry from '@sentry/react-native';

export const log: (...args: unknown[]) => void = __DEV__
  ? console.log.bind(console)
  : () => {};

export const warn: (...args: unknown[]) => void = __DEV__
  ? console.warn.bind(console)
  : () => {};

export const error: (...args: unknown[]) => void = __DEV__
  ? console.error.bind(console)
  : (e: unknown) => { Sentry.captureException(e); };
