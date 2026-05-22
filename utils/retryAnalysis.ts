import { resolveUrl, checkUrlStatus } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getValidThumbnail, getFallbackThumbnail, isSvgUrl } from './imageValidator';
import { getLinkById, updateLink } from './db';
import { Link } from '../interfaces/interfaces';
import i18n from '../locales';

export interface RetryResult {
  success: boolean;
  updatedFields?: Partial<Link>;
  error?: string;
}

export async function retryLinkAnalysis(linkId: string): Promise<RetryResult> {
  try {
    const existing = await getLinkById(linkId);
    if (!existing) {
      return { success: false, error: i18n.t('links.notFound') };
    }

    const { resolvedUrl, status, isAuthGated, originalUrl: resolvedOriginal } = await resolveUrl(existing.url);

    let title = existing.title;
    let description = existing.description;
    let image = existing.image;
    let favicon = existing.favicon;
    let author = existing.author;
    let domain = existing.domain;
    let platform = existing.platform;
    let platformIcon = existing.platformIcon;

    const newDomain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
    const platformInfo = getPlatform(resolvedUrl);

    const oEmbed = await fetchOEmbed(resolvedUrl);
    if (oEmbed) {
      author = oEmbed.author ?? existing.author;
      title = oEmbed.title || existing.title;
      image = getValidThumbnail(oEmbed.thumbnail, newDomain) ?? undefined;
      if (!favicon) favicon = getFallbackThumbnail(newDomain);
    } else {
      const preview = await fetchLinkMetadata(resolvedUrl);
      if (preview.title && preview.title !== 'Link') title = preview.title;
      if (preview.description) description = preview.description;
      if (preview.images?.[0]) image = getValidThumbnail(preview.images[0], newDomain) ?? undefined;
      const rawFavicon = preview.favicons?.[0];
      favicon = (rawFavicon && !isSvgUrl(rawFavicon)) ? rawFavicon : getFallbackThumbnail(newDomain);
    }

    domain = newDomain;
    platform = platformInfo?.name ?? existing.platform;
    platformIcon = platformInfo?.icon ?? existing.platformIcon;

    const changes: Partial<Link> = {
      title,
      description,
      image,
      favicon,
      author,
      domain,
      platform,
      platformIcon,
      url: resolvedUrl,
      originalUrl: resolvedOriginal !== resolvedUrl ? resolvedOriginal : existing.originalUrl,
      status: isAuthGated ? 'unknown' : status,
      lastCheckedAt: new Date().toISOString(),
    };

    await updateLink(linkId, changes);
    return { success: true, updatedFields: changes };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : i18n.t('notifications.unknownError') };
  }
}
