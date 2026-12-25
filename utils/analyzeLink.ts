import { cleanUrl } from './urlCleaner';
import { isShortenerUrl, resolveUrl } from './urlResolver';
import type { LinkErrorDetail } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import type { OEmbedResult } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import type { LinkPreviewResult } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getValidThumbnail, getFallbackThumbnail } from './imageValidator';
import { getImageExpiry } from './imageExpiry';
import { getDomain, matchesDomain } from './urlUtils';
import { assertSafeUrl } from './urlSafety';
import i18n from '../locales';
import { PLATFORMS } from './platformRegistry';
import { isPlaceholderTitle } from './placeholderTitles';

export interface AnalysisResult {
  cleanedUrl: string;
  resolvedUrl: string;
  originalUrl: string;
  isShortened: boolean;
  status: 'ok' | 'dead' | 'unknown';
  isAuthGated: boolean;
  errorDetail?: LinkErrorDetail;
  title: string;
  description: string;
  author?: string;
  image?: string;
  // ISO timestamp `image`'s signed CDN URL expires at, if any — see
  // imageExpiresAt on the Link interface.
  imageExpiresAt?: string;
  favicon: string;
  domain: string;
  platform?: string;
}

function classifyStatus(httpStatus: number): {
  status: 'ok' | 'dead' | 'unknown';
  isAuthGated: boolean;
  errorDetail?: LinkErrorDetail;
} {
  if (httpStatus === 0) return { status: 'unknown', isAuthGated: false, errorDetail: 'connection_failed' };
  if (httpStatus === 401) return { status: 'unknown', isAuthGated: true, errorDetail: 'auth_gated' };
  if (httpStatus === 403) return { status: 'unknown', isAuthGated: true, errorDetail: 'bot_blocked' };
  if (httpStatus === 429) return { status: 'unknown', isAuthGated: true, errorDetail: 'rate_limited' };
  if (httpStatus === 400) return { status: 'unknown', isAuthGated: false, errorDetail: 'bad_request' };
  if (httpStatus === 404 || httpStatus === 410) return { status: 'dead', isAuthGated: false };
  if (httpStatus >= 500) return { status: 'unknown', isAuthGated: false, errorDetail: 'connection_failed' };
  if (httpStatus >= 200 && httpStatus < 400) {
    return { status: 'ok', isAuthGated: false };
  }
  return { status: 'unknown', isAuthGated: false };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Resolves to whichever of `a`/`b` settles first, tagged with which one it
 * was — a small typed alternative to Promise.race that lets the caller tell
 * the two branches apart without `as` casts. */
function firstToSettle<A, B>(
  a: Promise<A>,
  b: Promise<B>,
): Promise<{ which: 'a'; value: A } | { which: 'b'; value: B }> {
  return Promise.race([
    a.then((value) => ({ which: 'a' as const, value })),
    b.then((value) => ({ which: 'b' as const, value })),
  ]);
}

// How long to keep waiting on the slower fetch once the faster one has
// already produced a usable title, before giving up on it. Tunable: 600ms
// captures most same-request-window arrivals (the field-merge below still
// combines both sources when the slow one lands in time) without holding up
// a save for a request that's going to take several more seconds.
const RACE_GRACE_MS = 600;

// A slug token that reads as a natural-language word: all lowercase
// ("tests") or Capitalized ("Tests"). Opaque IDs that happen to contain a
// hyphen or underscore fail this — Threads share links (/share/BAZ9q-TqaV/),
// Instagram shortcodes (/p/DA1b-c_XyZ/), YouTube IDs (/shorts/aB-cD_eF12) —
// because they mix case mid-token ("TqaV"), mix letters and digits
// ("BAZ9q"), or are all caps ("BAPGU").
const SLUG_WORD_RE = /^[A-Z]?[a-z]+$/;

/** Exported for app/quicksave.tsx's optimistic preview (plan §2.3) — a
 * synchronous, no-network guess at a title so the save screen has something
 * real to show at t=0, before analyzeLink() has even started. Returns null
 * rather than a guess built from an opaque ID: the caller shows a loading
 * shimmer for null, which beats a gibberish title like "BAZ9q TqaV" that
 * looks final until the real one replaces it. */
export function extractTitleFromUrlSlug(url: string): string | null {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    for (const seg of segments) {
      const decoded = decodeURIComponent(seg);
      const words = decoded.split(/[-_]/).filter(w => w.length >= 2);
      // At least two real words, and they must be most of the segment — a
      // trailing hash ("how-to-write-tests-3f2a1b") is fine, an ID is not.
      const realWords = words.filter(w => SLUG_WORD_RE.test(w)).length;
      if (words.length >= 2 && realWords >= 2 && realWords * 2 > words.length) {
        return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
      }
    }
  } catch {}
  return null;
}

/** Picks the preview image the same way for a fresh save (analyzeLink) and
 * for re-scraping an expired one (utils/refreshLinkImage.ts): oEmbed
 * thumbnail first, then the page's first og:image, then the YouTube maxres
 * upgrade, then the SSRF/expiry checks in getValidThumbnail. */
export function pickPreviewImage(
  oEmbed: OEmbedResult | null,
  metadata: LinkPreviewResult | null,
  domain: string,
): string | undefined {
  let rawImage: string | null = oEmbed?.thumbnail ?? null;
  if (!rawImage && metadata?.images?.length) {
    rawImage = metadata.images[0];
  }

  // YouTube oEmbed returns the medium-res hqdefault.jpg (480x360). The
  // maxresdefault.jpg (1280x720) variant exists for nearly all videos and is
  // the same URL with one filename swap. UI should fall back to hqdefault on
  // <Image onError> if maxres 404s on the rare video without it.
  if (rawImage && /^https?:\/\/i\.ytimg\.com\/vi\/[^/]+\/hqdefault\.jpg/.test(rawImage)) {
    rawImage = rawImage.replace('/hqdefault.jpg', '/maxresdefault.jpg');
  }

  return getValidThumbnail(rawImage, domain);
}

/** Injectable for tests only (see test/analyze-link-suite.ts) — real callers
 * never pass this, so `deps` defaults to the real network-calling functions
 * and behaviour is unchanged. Module-mocking doesn't reach these: they're
 * ESM imports resolved by tsx's own loader hooks, not require(), so the
 * CJS-style Module._resolveFilename patch test/shim.ts uses for
 * react-native/expo-sqlite has no effect on them. */
export interface AnalyzeLinkDeps {
  fetchMetadata?: typeof fetchLinkMetadata;
  fetchOEmbedFn?: typeof fetchOEmbed;
}

export async function analyzeLink(rawUrl: string, deps: AnalyzeLinkDeps = {}): Promise<AnalysisResult> {
  const fetchMetadata = deps.fetchMetadata ?? fetchLinkMetadata;
  const fetchOEmbedFn = deps.fetchOEmbedFn ?? fetchOEmbed;
  const cleanedUrl = cleanUrl(rawUrl);
  const isShortened = isShortenerUrl(cleanedUrl);

  // For shortener URLs (bit.ly, t.co, youtu.be, vm.tiktok.com, instagr.am,
  // fb.me, …) pre-resolve to the canonical URL before dispatching. Platform
  // oEmbed endpoints reject the short forms (publish.twitter.com/oembed
  // doesn't accept t.co URLs, etc.), and HTML metadata for the canonical
  // page is what we actually want anyway. Non-shorteners skip this hop and
  // keep their t=0 parallel dispatch — the extra HEAD only fires on the
  // ~1% of pasted links that are shorteners.
  let canonicalUrl = cleanedUrl;
  if (isShortened) {
    try {
      const resolved = await resolveUrl(cleanedUrl);
      canonicalUrl = cleanUrl(resolved.resolvedUrl) || cleanedUrl;
    } catch {
      canonicalUrl = cleanedUrl;
    }
  }

  const hasOEmbedProvider = PLATFORMS.some(
    p => p.oEmbedEndpoint && matchesDomain(canonicalUrl, p.domains),
  );

  // Fire both concurrently, same as before. What changed: previously this
  // awaited BOTH unconditionally (Promise.allSettled), so a hung oEmbed
  // endpoint (15s) held the UI even after HTML metadata answered in 300ms —
  // the single largest p95 contributor before this fix. Now: as soon as
  // whichever settles first has a usable title, give the other only
  // RACE_GRACE_MS to also land (still captured by the merge below if it
  // does), then stop waiting on it.
  //
  // Cancellation caveat: this does NOT abort the losing request's underlying
  // network call. Both fetchLinkMetadata() and fetchOEmbed() dedupe
  // concurrent callers of the same URL onto one shared in-flight promise
  // (their own `inFlight` maps) — aborting it here could kill a fetch a
  // DIFFERENT concurrent analyzeLink() call (e.g. the bulk import path,
  // which runs 6 at a time) is also waiting on. Doing this safely needs
  // reference-counted cancellation in both files, which is a bigger change
  // than this pure-JS phase scopes for. The loser keeps running in the
  // background to populate the cache for next time; we just stop waiting on
  // it for THIS save.
  const metadataPromise: Promise<LinkPreviewResult | null> = fetchMetadata(canonicalUrl).catch(() => null);
  const oEmbedPromise: Promise<OEmbedResult | null> = hasOEmbedProvider
    ? fetchOEmbedFn(canonicalUrl).catch(() => null)
    : Promise.resolve(null);

  const first = await firstToSettle(metadataPromise, oEmbedPromise);
  const firstTitle = first.which === 'a' ? first.value?.title : first.value?.title;

  let metadata: LinkPreviewResult | null;
  let oEmbed: OEmbedResult | null;

  if (firstTitle) {
    const GAVE_UP = Symbol('race-grace-expired');
    const other = first.which === 'a' ? oEmbedPromise : metadataPromise;
    const raced = await Promise.race([other, sleep(RACE_GRACE_MS).then(() => GAVE_UP)]);
    const otherValue = raced === GAVE_UP ? null : raced;
    if (first.which === 'a') {
      metadata = first.value;
      oEmbed = otherValue as OEmbedResult | null;
    } else {
      oEmbed = first.value;
      metadata = otherValue as LinkPreviewResult | null;
    }
  } else {
    // First-settled had nothing usable — we need the other one regardless of
    // how long it takes, so wait for it fully rather than cutting it off.
    if (first.which === 'a') {
      metadata = first.value;
      oEmbed = await oEmbedPromise;
    } else {
      oEmbed = first.value;
      metadata = await metadataPromise;
    }
  }

  const resolvedUrl = cleanUrl(metadata?.resolvedUrl ?? cleanedUrl);
  // For oEmbed-complete fast-path where we skipped fetchLinkMetadata,
  // treat the link as reachable (oEmbed API succeeded).
  const httpStatus = metadata?.httpStatus ?? (oEmbed ? 200 : 0);
  const { status, isAuthGated, errorDetail } = classifyStatus(httpStatus);

  // Needed before the merge below: isPlaceholderTitle() checks a candidate
  // title against the resolved URL's own platform name (e.g. a bare
  // "YouTube" title only counts as a placeholder on a youtube.com URL).
  const domain = getDomain(resolvedUrl) || getDomain(cleanedUrl) || 'unknown';

  let title = i18n.t('notifications.fallbackTitle');
  let description = '';
  let author: string | undefined;

  if (oEmbed) {
    if (__DEV__) console.log('[analyzeLink] oEmbed ✓ provider:', oEmbed.provider, '| title:', oEmbed.title);
    if (oEmbed.title && !isPlaceholderTitle(oEmbed.title, resolvedUrl)) {
      title = oEmbed.title;
    }
    author = oEmbed.author ?? undefined;
    description = oEmbed.description ?? '';
  }

  if (metadata) {
    if (__DEV__) console.log('[analyzeLink] metadata ✓ title:', metadata.title, '| author:', metadata.author);
    // Field-by-field merge: oEmbed wins per field when it provided that
    // field, otherwise HTML metadata fills the gap. Previously this was a
    // binary `if (!oEmbed)` gate, which discarded the entire HTML scrape
    // whenever oEmbed returned anything truthy — including the empty
    // {title: "", thumbnail: null, ...} shell that Instagram returns when
    // the Facebook Graph access_token is missing. Result: full caption +
    // og:image got thrown away, link saved as fallback "Link" title.
    const fallbackTitle = i18n.t('notifications.fallbackTitle');
    // Two independent guards against saving a fake title as if it were real:
    //  - isAuthGated: classifyStatus already determined (from the HTTP status
    //    code) that this response was a denial — a 403 Cloudflare challenge
    //    page, for instance. Its own <title> ("Just a moment...") is not the
    //    page's real title and must never overwrite the fallback.
    //  - isPlaceholderTitle: catches the httpStatus-200 cases classifyStatus
    //    has no signal for — a dead Threads post redirecting to its login
    //    wall, or a YouTube video whose empty-shell page just echoes "YouTube".
    // Confirmed against a real 267-link export; see utils/placeholderTitles.ts.
    if (
      (!title || title === fallbackTitle) &&
      metadata.title &&
      !isAuthGated &&
      !isPlaceholderTitle(metadata.title, resolvedUrl)
    ) {
      title = metadata.title;
    }
    if (!description && metadata.description) {
      description = metadata.description;
    }
    if (!author && metadata.author) author = metadata.author;
  }

  const platformInfo = getPlatform(resolvedUrl);

  if (domain === 'facebook.com') {
    title = title.replace(/^[^|]+\|\s*/, '');
  }

  const fallbackTitle = i18n.t('notifications.fallbackTitle');
  if (title === fallbackTitle) {
    const slugTitle = extractTitleFromUrlSlug(resolvedUrl) || extractTitleFromUrlSlug(cleanedUrl);
    if (slugTitle) title = slugTitle;
  }

  const image = pickPreviewImage(oEmbed, metadata, domain);
  const imageExpiryMs = image ? getImageExpiry(image) : null;

  // Prefer a favicon the page itself declared (already extracted and ranked
  // by extractFaviconCandidates — apple-touch-icon-precomposed down to a
  // bare shortcut icon) over Google's s2 re-render, which is capped at
  // 128px and costs one more third-party request per row. Falls back to the
  // Google service — same as before — when the page had none, or when its
  // declared favicon fails the SSRF check every image URL already goes
  // through via getValidThumbnail.
  const rawFavicon = metadata?.favicons?.[0];
  const favicon = (rawFavicon && assertSafeUrl(rawFavicon).ok)
    ? rawFavicon
    : getFallbackThumbnail(domain);

  return {
    cleanedUrl,
    resolvedUrl,
    originalUrl: cleanedUrl,
    isShortened,
    status,
    isAuthGated,
    errorDetail,
    title,
    description,
    author,
    image,
    imageExpiresAt: imageExpiryMs ? new Date(imageExpiryMs).toISOString() : undefined,
    favicon,
    domain,
    platform: platformInfo?.name,
  };
}
