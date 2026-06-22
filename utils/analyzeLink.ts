import { cleanUrl } from './urlCleaner';
import { isShortenerUrl, resolveUrl } from './urlResolver';
import type { LinkErrorDetail } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import type { OEmbedResult } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import type { LinkPreviewResult } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getValidThumbnail, getFallbackThumbnail } from './imageValidator';
import { getDomain, matchesDomain } from './urlUtils';
import i18n from '../locales';
import { PLATFORMS } from './platformRegistry';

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

function extractTitleFromUrlSlug(url: string): string | null {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    for (const seg of segments) {
      const decoded = decodeURIComponent(seg);
      const words = decoded.split(/[-_]/).filter(w => w.length >= 2);
      if (words.length >= 2) {
        return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
      }
    }
  } catch {}
  return null;
}

export async function analyzeLink(rawUrl: string): Promise<AnalysisResult> {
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

  const [metadataSettled, oEmbedSettled] = await Promise.allSettled([
    fetchLinkMetadata(canonicalUrl),
    hasOEmbedProvider ? fetchOEmbed(canonicalUrl) : Promise.resolve(null),
  ]);
  const metadata: LinkPreviewResult | null = metadataSettled.status === 'fulfilled' ? metadataSettled.value : null;
  const oEmbed: OEmbedResult | null = oEmbedSettled.status === 'fulfilled' ? oEmbedSettled.value : null;

  const resolvedUrl = cleanUrl(metadata?.resolvedUrl ?? cleanedUrl);
  // For oEmbed-complete fast-path where we skipped fetchLinkMetadata,
  // treat the link as reachable (oEmbed API succeeded).
  const httpStatus = metadata?.httpStatus ?? (oEmbed ? 200 : 0);
  const { status, isAuthGated, errorDetail } = classifyStatus(httpStatus);

  let title = i18n.t('notifications.fallbackTitle');
  let description = '';
  let author: string | undefined;
  let rawImage: string | null = null;

  if (oEmbed) {
    if (__DEV__) console.log('[analyzeLink] oEmbed ✓ provider:', oEmbed.provider, '| title:', oEmbed.title);
    title = oEmbed.title || title;
    rawImage = oEmbed.thumbnail;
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
    if ((!title || title === fallbackTitle) && metadata.title) {
      title = metadata.title;
    }
    if (!rawImage && metadata.images?.length) {
      rawImage = metadata.images[0];
    }
    if (!description && metadata.description) {
      description = metadata.description;
    }
    if (!author && metadata.author) author = metadata.author;
  }

  const domain = getDomain(resolvedUrl) || getDomain(cleanedUrl) || 'unknown';
  const platformInfo = getPlatform(resolvedUrl);

  if (domain === 'facebook.com') {
    title = title.replace(/^[^|]+\|\s*/, '');
  }

  const fallbackTitle = i18n.t('notifications.fallbackTitle');
  if (title === fallbackTitle) {
    const slugTitle = extractTitleFromUrlSlug(resolvedUrl) || extractTitleFromUrlSlug(cleanedUrl);
    if (slugTitle) title = slugTitle;
  }

  // YouTube oEmbed returns the medium-res hqdefault.jpg (480x360). The
  // maxresdefault.jpg (1280x720) variant exists for nearly all videos and is
  // the same URL with one filename swap. UI should fall back to hqdefault on
  // <Image onError> if maxres 404s on the rare video without it.
  if (rawImage && /^https?:\/\/i\.ytimg\.com\/vi\/[^/]+\/hqdefault\.jpg/.test(rawImage)) {
    rawImage = rawImage.replace('/hqdefault.jpg', '/maxresdefault.jpg');
  }

  const image = getValidThumbnail(rawImage, domain);

  const favicon = getFallbackThumbnail(domain);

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
    favicon,
    domain,
    platform: platformInfo?.name,
  };
}
