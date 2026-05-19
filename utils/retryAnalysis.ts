import { resolveUrl, checkUrlStatus } from './urlResolver';
import { fetchOEmbed } from './oEmbed';
import { fetchLinkMetadata } from './linkPreview';
import { getPlatform } from './getPlatform';
import { getLinkById, updateLink } from './db';
import { Link } from '../interfaces/interfaces';

export interface RetryResult {
  success: boolean;
  updatedFields?: Partial<Link>;
  error?: string;
}

export async function retryLinkAnalysis(linkId: string): Promise<RetryResult> {
  try {
    const existing = await getLinkById(linkId);
    if (!existing) {
      return { success: false, error: 'Link not found' };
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

    const oEmbed = await fetchOEmbed(resolvedUrl);
    if (oEmbed) {
      author = oEmbed.author ?? existing.author;
      title = oEmbed.title || existing.title;
      image = oEmbed.thumbnail ?? existing.image;
    } else {
      const preview = await fetchLinkMetadata(resolvedUrl);
      if (preview.title && preview.title !== 'Link') title = preview.title;
      if (preview.description) description = preview.description;
      if (preview.images?.[0]) image = preview.images[0];
      if (preview.favicons?.[0]) favicon = preview.favicons[0];
    }

    const newDomain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
    const platformInfo = getPlatform(resolvedUrl);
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
    return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
  }
}
