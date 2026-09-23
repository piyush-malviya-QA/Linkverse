import { pickUnfurlBotUA } from './linkPreview';
import { assertSafeUrl } from './urlSafety';
import { TTLCache } from './cache';

type ImageSource = { uri: string; headers?: Record<string, string> };

// imageSource() is a pure function of `uri`, but it's called from inside a
// FlatList row's render every time that row re-renders. Without memoizing
// the result, every call returns a brand-new object literal, so expo-image
// sees a new `source` identity each time even when the URL hasn't changed —
// defeating its own internal caching/recycling. 24h TTL and a generous cap
// (LRU-evicted via TTLCache) is just enough to survive a session; this is a
// render-identity aid, not a real cache.
const cache = new TTLCache<ImageSource>(24 * 60 * 60 * 1000, 1000);

function computeSource(uri: string): ImageSource {
  if (!assertSafeUrl(uri).ok) {
    return { uri: '' };
  }
  const botUA = pickUnfurlBotUA(uri);
  if (botUA) {
    return { uri, headers: { 'User-Agent': botUA } };
  }
  return { uri };
}

/**
 * Build an expo-image `source` for a remote URL, attaching a whitelisted
 * unfurl bot UA when the host requires one. Facebook's
 * lookaside.fbsbx.com/lookaside/crawler/media/ endpoint, for example,
 * serves a JS-redirect HTML page to default OkHttp UAs and only returns
 * JPEG bytes to facebookexternalhit/1.1.
 *
 * Returns `{ uri }` when no bot UA is needed (the common case), so the
 * call site stays a drop-in replacement for `{ uri }`.
 *
 * URLs that fail the SSRF safety check return an empty source so expo-image
 * never fetches from a private/internal host.
 */
export function imageSource(uri: string): ImageSource {
  const cached = cache.get(uri);
  if (cached) return cached;
  const result = computeSource(uri);
  cache.set(uri, result);
  return result;
}
