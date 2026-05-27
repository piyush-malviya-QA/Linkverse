import { pickUnfurlBotUA } from './linkPreview';

/**
 * Build an expo-image `source` for a remote URL, attaching a whitelisted
 * unfurl bot UA when the host requires one. Facebook's
 * lookaside.fbsbx.com/lookaside/crawler/media/ endpoint, for example,
 * serves a JS-redirect HTML page to default OkHttp UAs and only returns
 * JPEG bytes to facebookexternalhit/1.1.
 *
 * Returns `{ uri }` when no bot UA is needed (the common case), so the
 * call site stays a drop-in replacement for `{ uri }`.
 */
export function imageSource(uri: string): { uri: string; headers?: Record<string, string> } {
  const botUA = pickUnfurlBotUA(uri);
  if (botUA) {
    return { uri, headers: { 'User-Agent': botUA } };
  }
  return { uri };
}
