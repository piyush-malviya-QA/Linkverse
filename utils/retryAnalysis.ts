import { analyzeLink } from './analyzeLink';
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

    const result = await analyzeLink(existing.url);

    const changes: Partial<Link> = {
      title: result.title || existing.title,
      description: result.description || existing.description,
      image: result.image ?? existing.image,
      favicon: result.favicon || existing.favicon,
      author: result.author ?? existing.author,
      domain: result.domain || existing.domain,
      platform: result.platform ?? existing.platform,
      platformIcon: result.platformIcon ?? existing.platformIcon,
      url: result.resolvedUrl,
      originalUrl: result.originalUrl !== result.resolvedUrl ? result.originalUrl : existing.originalUrl,
      status: result.isAuthGated ? 'unknown' : result.status,
      errorDetail: result.errorDetail,
      lastCheckedAt: new Date().toISOString(),
    };

    await updateLink(linkId, changes);
    return { success: true, updatedFields: changes };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : i18n.t('notifications.unknownError') };
  }
}
