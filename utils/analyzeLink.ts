import { cleanUrl } from './urlCleaner';
import { isShortenerDomain } from './urlResolver';
import type { LinkErrorDetail } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import type { OEmbedResult } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import type { LinkPreviewResult } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getValidThumbnail, getFallbackThumbnail, isSvgUrl, proxySvgForAndroid } from './imageValidator';
import { Platform } from 'react-native';
import { getDomain, matchesDomain } from './urlUtils';
import { PLATFORMS } from './platformRegistry';
import i18n from '../locales';

function isOEmbedCompletePlatform(url: string): boolean {
  return PLATFORMS.some(p => p.oEmbedComplete && p.oEmbedEndpoint && matchesDomain(url, p.domains));
}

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
  platformIcon?: string;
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
  if (httpStatus === 404 || httpStatus === 410 || httpStatus >= 500) return { status: 'dead', isAuthGated: false };
  if (httpStatus >= 200 && httpStatus < 400) {
    return { status: 'ok', isAuthGated: false };
  }
  return { status: 'unknown', isAuthGated: false };
}

export async function analyzeLink(rawUrl: string): Promise<AnalysisResult> {
  const cleanedUrl = cleanUrl(rawUrl);
  const isShortened = isShortenerDomain(cleanedUrl);

  let metadata: LinkPreviewResult | null = null;
  let oEmbed: OEmbedResult | null = null;

  if (isOEmbedCompletePlatform(cleanedUrl)) {
    try {
      oEmbed = await fetchOEmbed(cleanedUrl);
    } catch {
      oEmbed = null;
    }

    if (oEmbed?.title && (oEmbed.thumbnail || oEmbed.author)) {
      // oEmbed returned complete data — skip the full HTML fetch entirely.
      // resolvedUrl falls back to cleanedUrl, httpStatus defaults to 200.
    } else {
      // oEmbed incomplete for this platform — fall back to parallel fetch
      oEmbed = null;
      const [metadataSettled, oEmbedSettled] = await Promise.allSettled([
        fetchLinkMetadata(cleanedUrl),
        fetchOEmbed(cleanedUrl),
      ]);
      metadata = metadataSettled.status === 'fulfilled' ? metadataSettled.value : null;
      oEmbed = oEmbedSettled.status === 'fulfilled' ? oEmbedSettled.value : null;
    }
  } else {
    const [metadataSettled, oEmbedSettled] = await Promise.allSettled([
      fetchLinkMetadata(cleanedUrl),
      fetchOEmbed(cleanedUrl),
    ]);
    metadata = metadataSettled.status === 'fulfilled' ? metadataSettled.value : null;
    oEmbed = oEmbedSettled.status === 'fulfilled' ? oEmbedSettled.value : null;

    const resolvedForRetry = cleanUrl(metadata?.resolvedUrl ?? cleanedUrl);
    if (!oEmbed && resolvedForRetry !== cleanedUrl) {
      try { oEmbed = await fetchOEmbed(resolvedForRetry); } catch { oEmbed = null; }
    }
  }

  const resolvedUrl = cleanUrl(metadata?.resolvedUrl ?? cleanedUrl);
  // For oEmbed-complete fast-path where we skipped fetchLinkMetadata,
  // treat the link as reachable (oEmbed API succeeded).
  const httpStatus = metadata?.httpStatus ?? (oEmbed ? 200 : 0);
  const { status, isAuthGated, errorDetail } = classifyStatus(httpStatus);

  let title = i18n.t('notifications.fallbackTitle');
  let description = '';
  let author: string | undefined;
  let rawImage: string | null = null;
  let rawFavicon: string | null = null;

  if (oEmbed) {
    if (__DEV__) console.log('[analyzeLink] oEmbed ✓ provider:', oEmbed.provider, '| title:', oEmbed.title);
    title = oEmbed.title || title;
    rawImage = oEmbed.thumbnail;
    author = oEmbed.author ?? undefined;
  }

  if (metadata) {
    if (__DEV__) console.log('[analyzeLink] metadata ✓ title:', metadata.title, '| author:', metadata.author);
    if (!oEmbed) {
      title = metadata.title || title;
      description = metadata.description || '';
      rawImage = metadata.images?.[0] ?? null;
    }
    rawFavicon = metadata.favicons?.[0] ?? null;
    if (!author && metadata.author) author = metadata.author;
  }

  const domain = getDomain(resolvedUrl) || getDomain(cleanedUrl) || 'unknown';
  const platformInfo = getPlatform(resolvedUrl);

  if (domain === 'facebook.com') {
    title = title.replace(/^[^|]+\|\s*/, '');
  }

  const image = getValidThumbnail(rawImage, domain);

  let favicon: string;
  if (!rawFavicon) {
    favicon = getFallbackThumbnail(domain);
  } else if (isSvgUrl(rawFavicon)) {
    favicon = Platform.OS === 'android' ? proxySvgForAndroid(rawFavicon, 64) : rawFavicon;
  } else {
    favicon = rawFavicon;
  }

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
    platformIcon: platformInfo?.icon,
  };
}
