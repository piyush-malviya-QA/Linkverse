import { Link } from '../interfaces/interfaces';
import { ParsedBookmark } from './bookmarkParser';
import { cleanUrl } from './urlCleaner';
import { assertSafeUrl } from './urlSafety';
import { analyzeLink } from './analyzeLink';
import { generateLinkId } from './idGenerator';
import { saveLinkWithDuplicateCheck } from './db';
import i18n from '../locales';

// Metadata is fetched synchronously per link (not deferred to a background
// pass), so the user is expected to keep the app open for the duration of
// the import — see app/import.tsx for the keep-awake + progress UI. Running
// a small number of analyzeLink() calls concurrently is what keeps a
// multi-hundred-link import to a matter of minutes instead of one-at-a-time.
const CONCURRENCY = 6;

export interface ImportProgress {
  phase: 'importing' | 'done';
  processed: number;
  total: number;
  imported: number;
  duplicates: number;
  skipped: number;
}

export interface ImportSummary {
  total: number;
  imported: number;
  duplicates: number;
  skipped: number;
  dateRange?: { earliest: string; latest: string };
}

export interface ImportPreview {
  total: number;
  unreadCount: number;
  archivedCount: number;
  tagCount: number;
  dateRange?: { earliest: string; latest: string };
}

function computeDateRange(bookmarks: ParsedBookmark[]): { earliest: string; latest: string } | undefined {
  if (bookmarks.length === 0) return undefined;
  let earliest = bookmarks[0].savedAt;
  let latest = bookmarks[0].savedAt;
  for (const b of bookmarks) {
    if (b.savedAt < earliest) earliest = b.savedAt;
    if (b.savedAt > latest) latest = b.savedAt;
  }
  return { earliest, latest };
}

export function summarizeForPreview(bookmarks: ParsedBookmark[]): ImportPreview {
  const total = bookmarks.length;
  const unreadCount = bookmarks.filter((b) => b.status === 'unread').length;
  const archivedCount = total - unreadCount;
  const tagSet = new Set<string>();
  bookmarks.forEach((b) => b.tags.forEach((tag) => tagSet.add(tag)));
  return {
    total,
    unreadCount,
    archivedCount,
    tagCount: tagSet.size,
    dateRange: computeDateRange(bookmarks),
  };
}

type ImportOutcome = 'imported' | 'duplicate' | 'skipped';

async function importOne(bookmark: ParsedBookmark, collectionId?: string): Promise<ImportOutcome> {
  let cleaned: string;
  try {
    cleaned = cleanUrl(bookmark.url);
    if (!cleaned) return 'skipped';
  } catch {
    return 'skipped';
  }

  // Safety check must happen before analyzeLink ever fetches the URL —
  // imported bookmark files are untrusted user-supplied data.
  const safety = assertSafeUrl(cleaned);
  if (!safety.ok) return 'skipped';

  let result;
  try {
    result = await analyzeLink(cleaned);
  } catch {
    return 'skipped';
  }

  // analyzeLink always resolves with a title (falling back to the generic
  // "Link" placeholder on total fetch failure) — prefer the bookmark file's
  // own title over that generic placeholder, since it's usually more
  // accurate/user-curated than nothing.
  const fallbackTitle = i18n.t('notifications.fallbackTitle');
  const title = result.title && result.title !== fallbackTitle
    ? result.title
    : (bookmark.title || result.resolvedUrl);

  const linkToSave: Link = {
    id: await generateLinkId(),
    url: result.resolvedUrl,
    originalUrl: result.originalUrl !== result.resolvedUrl ? result.originalUrl : undefined,
    status: result.status,
    errorDetail: result.errorDetail,
    title,
    description: result.description,
    author: result.author,
    domain: result.domain,
    platform: result.platform,
    image: result.image,
    imageExpiresAt: result.imageExpiresAt,
    favicon: result.favicon,
    createdAt: bookmark.savedAt,
    lastCheckedAt: new Date().toISOString(),
    state: bookmark.status,
    tags: bookmark.tags,
    collectionId,
    pinned: false,
    resurfaceEnabled: false,
  };

  const saveResult = await saveLinkWithDuplicateCheck(linkToSave);
  if (saveResult.duplicate) return 'duplicate';
  return saveResult.success ? 'imported' : 'skipped';
}

export async function importBookmarks(
  bookmarks: ParsedBookmark[],
  options: { collectionId?: string; onProgress?: (progress: ImportProgress) => void }
): Promise<ImportSummary> {
  const total = bookmarks.length;
  let imported = 0, duplicates = 0, skipped = 0, processed = 0;

  for (let i = 0; i < total; i += CONCURRENCY) {
    const chunk = bookmarks.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(chunk.map((b) => importOne(b, options.collectionId)));
    for (const outcome of outcomes) {
      processed++;
      if (outcome === 'imported') imported++;
      else if (outcome === 'duplicate') duplicates++;
      else skipped++;
    }
    options.onProgress?.({ phase: 'importing', processed, total, imported, duplicates, skipped });
  }

  options.onProgress?.({ phase: 'done', processed, total, imported, duplicates, skipped });

  return { total, imported, duplicates, skipped, dateRange: computeDateRange(bookmarks) };
}
