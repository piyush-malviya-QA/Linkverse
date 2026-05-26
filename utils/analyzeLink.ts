import { cleanUrl } from './urlCleaner';
import { resolveUrl } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getValidThumbnail, getFallbackThumbnail, isSvgUrl, proxySvgForAndroid } from './imageValidator';
import { Platform } from 'react-native';
import { getDomain } from './urlUtils';
import i18n from '../locales';

export interface AnalysisResult {
  cleanedUrl: string;
  resolvedUrl: string;
  originalUrl: string;
  isShortened: boolean;
  status: 'ok' | 'dead' | 'unknown';
  isAuthGated: boolean;
  errorDetail?: 'auth_gated' | 'bot_blocked' | 'rate_limited'
    | 'bad_request' | 'timeout' | 'connection_failed';
  title: string;
  description: string;
  author?: string;
  image?: string;
  favicon: string;
  domain: string;
  platform?: string;
  platformIcon?: string;
}

export async function analyzeLink(rawUrl: string): Promise<AnalysisResult> {
  const cleanedUrl = cleanUrl(rawUrl);

  const { resolvedUrl, originalUrl, isShortened, status, isAuthGated, errorDetail } = await resolveUrl(cleanedUrl);

  const cleanedResolved = cleanUrl(resolvedUrl);

  // Fire oEmbed and metadata fetch in parallel — prefer oEmbed result, use metadata as fallback
  const [oEmbedSettled, metadataSettled] = await Promise.allSettled([
    fetchOEmbed(cleanedResolved),
    fetchLinkMetadata(cleanedResolved),
  ]);

  const oEmbed = oEmbedSettled.status === 'fulfilled' ? oEmbedSettled.value : null;
  const metadata = metadataSettled.status === 'fulfilled' ? metadataSettled.value : null;

  let title = i18n.t('notifications.fallbackTitle');
  let description = '';
  let author: string | undefined;
  let rawImage: string | null = null;
  let rawFavicon: string | null = null;

  if (oEmbed) {
    console.log('[analyzeLink] oEmbed ✓ provider:', oEmbed.provider, '| title:', oEmbed.title);
    title = oEmbed.title || title;
    rawImage = oEmbed.thumbnail;
    author = oEmbed.author ?? undefined;
  }

  if (metadata) {
    console.log('[analyzeLink] metadata ✓ title:', metadata.title, '| author:', metadata.author);
    if (!oEmbed) {
      // Only take title/desc/image from metadata if oEmbed didn't provide them
      title = metadata.title || title;
      description = metadata.description || '';
      rawImage = metadata.images?.[0] ?? null;
    }
    rawFavicon = metadata.favicons?.[0] ?? null;
    if (!author && metadata.author) author = metadata.author;
  }

  const domain = getDomain(cleanedResolved) || getDomain(cleanedUrl) || 'unknown';
  const platformInfo = getPlatform(cleanedResolved);

  // Facebook packs engagement stats into og:title: "१३ लाख व्ह्यू · ७२ ह प्रतिक्रिया | <actual title> | <page>"
  // Strip everything up to and including the first " | " to leave just the post text.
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
    resolvedUrl: cleanedResolved,
    originalUrl,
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
