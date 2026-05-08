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

export async function autoSave(sharedUrl: string): Promise<void> {
  notify('Saving link…', '', { type: 'saving' }).catch(() => {});
  try {
    // Duplicate check on raw shared URL
    const existingByShared = await findByUrl(sharedUrl);
    if (existingByShared) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByShared.id });
      return;
    }

    // Resolve redirects
    let resolvedUrl: string;
    let originalUrl: string;
    try {
      const resolved = await resolveUrl(sharedUrl);
      resolvedUrl = resolved.resolvedUrl;
      originalUrl = resolved.originalUrl;
    } catch {
      await notify('Failed to save', 'Could not resolve URL', {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    // Duplicate check on resolved URL (catches shortened URLs)
    const existingByResolved = await findByUrl(resolvedUrl);
    if (existingByResolved) {
      await notify('Already saved', '', { type: 'duplicate', linkId: existingByResolved.id });
      return;
    }

    // Dead link check
    const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);
    if (status === 'dead') {
      await notify('Failed to save', 'Link appears to be dead', {
        type: 'failure',
        sharedUrl,
      });
      return;
    }

    // Metadata pipeline
    let preview = { title: 'Link', description: '', image: null as string | null };
    let favicon: string | null = null;

    const oEmbed = await fetchOEmbed(resolvedUrl);
    if (oEmbed) {
      preview = {
        title: oEmbed.title || 'Link',
        description: oEmbed.author ? `by ${oEmbed.author}` : '',
        image: oEmbed.thumbnail,
      };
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
          preview = {
            title: result.title || 'Link',
            description: result.description || '',
            image: result.images?.[0] || null,
          };
          favicon = result.favicons?.[0] || null;
        }
      } catch {
        // Proceed with default preview on error
      }
    }

    const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
    const platformInfo = getPlatform(resolvedUrl);

    const link: Link = {
      id: await generateLinkId(),
      url: resolvedUrl,
      originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
      status: isAuthGated ? 'unknown' : status,
      title: preview.title,
      description: preview.description,
      domain,
      platform: platformInfo?.name,
      platformIcon: platformInfo?.icon,
      image: preview.image || undefined,
      favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
      createdAt: new Date().toISOString(),
      state: 'unread',
      pinned: false,
      tags: [],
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
