import * as Sentry from '@sentry/react-native';

// Dev-only console helpers — unchanged behaviour for existing consumers that
// previously imported these from `logger.ts`.
export const log: (...args: unknown[]) => void = __DEV__
  ? console.log.bind(console)
  : () => {};

export const warn: (...args: unknown[]) => void = __DEV__
  ? console.warn.bind(console)
  : () => {};

interface CaptureOptions {
  /** Coarse failure domain, attached as a Sentry tag for grouping/filtering. */
  domain?: string;
  /** Extra structured context. Scrubbed by `scrubSentryEvent` before send. */
  extra?: Record<string, unknown>;
}

/**
 * Report a failure. In dev it logs to the console; in production it forwards to
 * Sentry. Silent when the user has opted out — that is enforced centrally by the
 * `beforeSend` hook in `Sentry.init` (see app/_layout.tsx), so callers never
 * need to check the opt-out flag themselves.
 */
export function capture(err: unknown, options: CaptureOptions = {}): void {
  const { domain, extra } = options;
  if (__DEV__) {
    console.error(domain ? `[${domain}]` : '[capture]', err, extra ?? '');
    return;
  }
  Sentry.captureException(err, {
    tags: domain ? { domain } : undefined,
    extra,
  });
}

export function captureDbInit(err: unknown): void {
  capture(err, { domain: 'db-init' });
}

export function captureMigration(err: unknown, version: string): void {
  capture(err, { domain: 'migration', extra: { version } });
}

export function captureLinkFetch(err: unknown, url?: string): void {
  capture(err, { domain: 'link-fetch', extra: { url } });
}

export function captureQuickSave(err: unknown): void {
  capture(err, { domain: 'quicksave' });
}

export function captureLoadScreen(err: unknown, screen?: string): void {
  capture(err, { domain: 'load-screen', extra: { screen } });
}
