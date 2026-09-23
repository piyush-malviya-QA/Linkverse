import { getPlatform } from './getPlatform';

// Detects when an extracted <title> is not real page content but a
// placeholder shown instead of it — a bot-challenge interstitial, a login
// wall, or an empty-shell page that just echoes the site's own name.
//
// Confirmed against a real 267-link Linkverse export (see the plan's
// "Real-world evidence" section): a Cloudflare challenge page ("Just a
// moment...") saved over Udemy's real course title, a Threads login wall
// ("Threads • Log in") saved after a post's signed URL went stale, and a
// bare "YouTube" saved after a video's oEmbed call silently failed. All
// three return HTTP 200 — classifyStatus() has no status-code signal to
// catch them, and nothing before this checked the title's content at all
// (grepped; the only precedent is oEmbed.ts's empty-shell guard and
// urlResolver.ts's bodyLooksLikeHtml, which runs the opposite direction).
//
// Deliberately narrow: exact-string matches plus one generalized "title is
// exactly this URL's own platform name" check, no fuzzy/regex heuristics. A
// false positive here discards a page's genuinely short, legitimate title,
// which is worse than the bug being fixed. Widen only when a replay run
// (test/replay-export.ts) finds a new confirmed case — one string at a time.
const KNOWN_PLACEHOLDER_TITLES = new Set([
  'Just a moment...', // Cloudflare challenge page (also covered at the status
                       // level when httpStatus is 403 — kept here too since
                       // some Cloudflare configurations return 200)
  'Threads • Log in',  // Threads' login wall, served at HTTP 200 for a dead
                        // or access-revoked post (e.g. an expired signed
                        // share URL redirecting to ?error=invalid_post)
]);

export function isPlaceholderTitle(title: string, url: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return false;

  if (KNOWN_PLACEHOLDER_TITLES.has(trimmed)) return true;

  // A title that is exactly the platform's own name (e.g. a bare "YouTube")
  // is what an empty-shell page shows when the real per-item title never
  // loaded server-side. Only matches when it's THIS url's own platform, not
  // any short title in general.
  const platform = getPlatform(url);
  if (platform && trimmed.toLowerCase() === platform.name.toLowerCase()) return true;

  return false;
}
