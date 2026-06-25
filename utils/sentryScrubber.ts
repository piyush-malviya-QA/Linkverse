import type { ErrorEvent } from '@sentry/react-native';

const SENSITIVE_KEYS = new Set([
  'url', 'sharedurl', 'link', 'linkid', 'token', 'authorization',
  'cookie', 'accesstoken', 'refreshtoken', 'password', 'secret',
]);

const URL_PATTERN = /^https?:\/\/[^\s]+$/i;

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    if (URL_PATTERN.test(value)) {
      try {
        return new URL(value).origin;
      } catch {
        return '[redacted-url]';
      }
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      const lower = key.toLowerCase();
      if (SENSITIVE_KEYS.has(lower) || lower.startsWith('link')) {
        out[key] = '[redacted]';
      } else {
        out[key] = redactValue(val);
      }
    }
    return out;
  }
  return value;
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent | null {
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map(crumb => {
      if (crumb.data) {
        crumb.data = redactValue(crumb.data) as Record<string, unknown>;
      }
      if (crumb.message && typeof crumb.message === 'string') {
        crumb.message = crumb.message.replace(/https?:\/\/[^\s]+/gi, (m) => {
          try { return new URL(m).origin; } catch { return '[redacted-url]'; }
        });
      }
      return crumb;
    });
  }

  if (event.request) {
    if (event.request.url) {
      try {
        event.request.url = new URL(event.request.url).origin;
      } catch {
        delete event.request.url;
      }
    }
    if (event.request.headers) {
      delete event.request.headers;
    }
  }

  if (event.user) {
    delete event.user.ip_address;
  }

  if (event.extra) {
    event.extra = redactValue(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = redactValue(event.contexts) as typeof event.contexts;
  }

  return event;
}
