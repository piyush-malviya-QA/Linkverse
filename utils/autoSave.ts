import * as Notifications from 'expo-notifications';
import { getLinkPreview } from 'link-preview-js';
import { resolveUrl } from './urlResolver';
import { checkLinkStatus } from './linkChecker';
import { resolveDNSHost } from './dnsResolver';
import { fetchOEmbed } from './oEmbed';
import { getPlatform } from './getPlatform';
import { generateLinkId } from './idGenerator';
import { findByUrl, saveLink } from './db';
import { Link } from '../interfaces/interfaces';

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
  const { resolvedUrl, originalUrl } = await resolveUrl(urlToResolve);
  const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);

  let title = 'Link';
  let description = '';
  let image: string | null = null;
  let favicon: string | null = null;
  let oEmbedAuthor: string | null = null;

  const oEmbed = await fetchOEmbed(resolvedUrl);
  if (oEmbed) {
    oEmbedAuthor = oEmbed.author;
    title = oEmbed.title || 'Link';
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
        title = result.title || 'Link';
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
      favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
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
  notify('Saving link…', '', { type: 'saving' }).catch(() => {});
  try {
    // Duplicate check on raw shared URL
    const existingByShared = await findByUrl(sharedUrl);
    if (existingByShared) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByShared.id });
      return;
    }

    // Fetch metadata (resolves URL, checks health, fetches preview)
    let meta;
    try {
      meta = await fetchLinkMetadata(sharedUrl);
    } catch {
      await notify('Failed to save', 'Could not resolve URL', {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    // Duplicate check on resolved URL
    const existingByResolved = await findByUrl(meta.resolvedUrl);
    if (existingByResolved) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByResolved.id });
      return;
    }

    // Dead link check
    if (meta.status === 'dead') {
      await notify('Failed to save', 'Link appears to be dead', {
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
    };

    await saveLink(link);
    await notify('✓ Link saved', '', { type: 'success' });
  } catch {
    await notify('Failed to save', 'Something went wrong', {
      type: 'failure',
      sharedUrl,
    });
  }
}
