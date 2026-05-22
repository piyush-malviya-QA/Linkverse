import * as Notifications from 'expo-notifications';
import { getLinkPreview } from 'link-preview-js';
import { resolveUrl } from './urlResolver';
import { resolveDNSHost } from './dnsResolver';
import { fetchOEmbed } from './oEmbed';
import { getPlatform } from './getPlatform';
import { generateLinkId } from './idGenerator';
import { findByUrl, saveLinkWithDuplicateCheck } from './db';
import { Link } from '../interfaces/interfaces';
import { isSvgUrl, getFallbackThumbnail } from './imageValidator';
import i18n from '../locales';

async function notify(
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title, body: body || undefined, data },
    trigger: null,
  });
}

export interface LinkMetadata {
  title: string;
  description: string;
  image: string | null;
  favicon: string;
  domain: string;
  platform?: string;
  platformIcon?: string;
  oEmbedAuthor?: string;
}

export async function fetchLinkMetadata(
  urlToResolve: string
): Promise<{ metadata: LinkMetadata; resolvedUrl: string; originalUrl: string; status: 'ok' | 'dead' | 'unknown'; isAuthGated: boolean }> {
  const { resolvedUrl, originalUrl, status, isAuthGated } = await resolveUrl(urlToResolve);

  let title = i18n.t('notifications.fallbackTitle');
  let description = '';
  let image: string | null = null;
  let favicon: string | null = null;
  let oEmbedAuthor: string | null = null;

  const oEmbed = await fetchOEmbed(resolvedUrl);
  if (oEmbed) {
    oEmbedAuthor = oEmbed.author;
      title = oEmbed.title || i18n.t('notifications.fallbackTitle');
    description = '';
    image = oEmbed.thumbnail;
  } else {
    try {
      const result = await Promise.race([
        getLinkPreview(resolvedUrl, {
          timeout: 9000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          followRedirects: 'follow',
          resolveDNSHost,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 10000)
        ),
      ]);
      if ('title' in result) {
        title = result.title || i18n.t('notifications.fallbackTitle');
        description = result.description || '';
        image = result.images?.[0] || null;
        favicon = result.favicons?.[0] || null;
      }
    } catch {
      // Proceed with defaults
    }
  }

  const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
  const platformInfo = getPlatform(resolvedUrl);

  return {
    metadata: {
      title,
      description,
      image,
      favicon: (favicon && !isSvgUrl(favicon)) ? favicon : getFallbackThumbnail(domain),
      domain,
      platform: platformInfo?.name,
      platformIcon: platformInfo?.icon,
      oEmbedAuthor: oEmbedAuthor ?? undefined,
    },
    resolvedUrl,
    originalUrl,
    status: isAuthGated ? 'unknown' : status,
    isAuthGated,
  };
}

export async function autoSave(
  sharedUrl: string,
  options?: { tags?: string[]; collectionId?: string }
): Promise<void> {
  notify(i18n.t('notifications.savingLink'), '', { type: 'saving' }).catch(() => {});
  try {
    const normalizedUrl = sharedUrl.trim().startsWith('http') ? sharedUrl.trim() : `https://${sharedUrl.trim()}`;

    const existingByShared = await findByUrl(normalizedUrl);
    if (existingByShared) {
      await notify(i18n.t('notifications.alreadySaved'), '', { type: 'duplicate', linkId: existingByShared.id });
      return;
    }

    let meta;
    try {
      meta = await fetchLinkMetadata(normalizedUrl);
    } catch {
      await notify(i18n.t('notifications.failedToSave'), i18n.t('notifications.couldNotResolveUrl'), {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    const existingByResolved = await findByUrl(meta.resolvedUrl);
    if (existingByResolved) {
      await notify(i18n.t('notifications.alreadySaved'), '', { type: 'duplicate', linkId: existingByResolved.id });
      return;
    }

    if (meta.status === 'dead') {
      await notify(i18n.t('notifications.failedToSave'), i18n.t('notifications.linkAppearsDead'), {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    const link: Link = {
      id: await generateLinkId(),
      url: meta.resolvedUrl,
      originalUrl: meta.originalUrl !== meta.resolvedUrl ? meta.originalUrl : undefined,
      status: meta.status,
      title: meta.metadata.title,
      description: meta.metadata.description,
      domain: meta.metadata.domain,
      platform: meta.metadata.platform,
      platformIcon: meta.metadata.platformIcon,
      image: meta.metadata.image || undefined,
      favicon: meta.metadata.favicon,
      createdAt: new Date().toISOString(),
      state: 'unread',
      pinned: false,
      tags: options?.tags ?? [],
      collectionId: options?.collectionId,
      ignored: false,
      resurfaceEnabled: false,
      resurfaceIntervalIdx: -1,
      lastSurfacedAt: undefined,
      nextResurfaceAt: undefined,
      reminderChoice: undefined,
      readAt: undefined,
      skipResurface: false,
    };

    const result = await saveLinkWithDuplicateCheck(link);
    if (result.duplicate) {
      await notify(i18n.t('notifications.alreadySaved'), '', { type: 'duplicate', linkId: link.id });
      return;
    }
    if (!result.success) {
      await notify(i18n.t('notifications.failedToSave'), i18n.t('notifications.couldNotSaveLink'), { type: 'failure', sharedUrl });
      return;
    }
    await notify(i18n.t('notifications.linkSaved'), '', { type: 'success' });
  } catch {
    await notify(i18n.t('notifications.failedToSave'), i18n.t('notifications.somethingWentWrong'), {
      type: 'failure',
      sharedUrl,
    });
  }
}
