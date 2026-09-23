// NOTE: This module decodes HTML entities — it is NOT a security sanitizer.
// It does not strip tags, scripts, or dangerous attributes. Use `escapeHtml`
// below if you need to safely render untrusted text in an HTML context.

import { decodeHTML } from 'entities';

/**
 * Decode HTML entities in extracted metadata text.
 *
 * Delegates to `entities` — the same decoder htmlparser2 uses internally for
 * `decodeEntities: true`. Previously this was a hand-rolled map of seven named
 * entities plus numeric escapes, which meant the regex fast path in
 * linkPreview.ts and the htmlparser2 fallback path DISAGREED: a title
 * containing `&mdash;`, `&rsquo;`, `&nbsp;` or any accented-letter entity came
 * out literally on the fast path and correctly on the slow one. Those are
 * common in real page titles, so saved links kept the raw entity text.
 *
 * `entities` is already in the bundle via htmlparser2, so this costs nothing.
 */
export function decodeHtmlEntities(text: string): string {
  if (!text || text.indexOf('&') === -1) return text;
  return decodeHTML(text);
}

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
};

const ESCAPE_RE = /[&<>"']/g;

export function escapeHtml(text: string): string {
  if (!text) return text;
  return text.replace(ESCAPE_RE, ch => ESCAPE_MAP[ch] ?? ch);
}
