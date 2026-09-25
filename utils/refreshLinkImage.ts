import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchLinkMetadata } from './linkPreview';
import { fetchOEmbed } from './oEmbed';
import { pickPreviewImage } from './analyzeLink';
import { getDomain } from './urlUtils';
import { TTLCache } from './cache';
import { getLinksWithImages, updateLink } from './db';
import { getImageExpiry } from './imageExpiry';
import { IMAGE_REFRESH_LAST_RUN_KEY } from './settingsKeys';
import { log } from './sentry';

// Signed CDN preview images (Instagram/Facebook fbcdn, S3, CloudFront) expire;
// once they do the CDN answers 403 forever. These helpers re-scrape the page
// for its current image and write it back through updateLink(), which also
// queues the change for sync so every other device picks up the fresh URL.

/** Don't re-scrape the same link more than once per window. A deleted or
 * login-walled post keeps failing, and each attempt costs 1–2 requests. */
const COOLDOWN_MS = 6 * 60 * 60 * 1000;
const MAX_CONCURRENT = 3;
/** Refresh ahead of expiry so a card never gets to show the broken state. */
const EXPIRY_HORIZON_MS = 48 * 60 * 60 * 1000;
const PROACTIVE_MIN_INTERVAL_MS = 12 * 60 * 60 * 1000;

const attempted = new TTLCache<true>(COOLDOWN_MS, 2000);
const inFlight = new Map<string, Promise<string | null>>();

let active = 0;
const waiters: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}

async function doRefresh(link: { id: string; url: string; image?: string }): Promise<string | null> {
  const domain = getDomain(link.url) || 'unknown';
  const [metadata, oEmbed] = await Promise.all([
    fetchLinkMetadata(link.url, { bypassCache: true }).catch(() => null),
    fetchOEmbed(link.url, { bypassCache: true }).catch(() => null),
  ]);
  // A 4xx/5xx page (login wall, bot block, deleted post) has no trustworthy
  // og:image; keep what we have rather than overwrite it with a stub's image.
  const usableMetadata = metadata && metadata.httpStatus >= 200 && metadata.httpStatus < 400 ? metadata : null;

  const image = pickPreviewImage(oEmbed, usableMetadata, domain);
  if (!image) {
    log('[refreshLinkImage] ✗ no fresh image for', link.id);
    return null;
  }
  if (image !== link.image) {
    // Store the new URL's own expiry alongside it (null for a plain,
    // unsigned URL) so the next check reads a column instead of re-parsing
    // the URL — and so this update, synced whole, updates the expiry on
    // every other device without any of them re-fetching.
    const imageExpiresAt = getImageExpiry(image);
    await updateLink(link.id, {
      image,
      imageExpiresAt: imageExpiresAt ? new Date(imageExpiresAt).toISOString() : undefined,
    });
    log('[refreshLinkImage] ✓ refreshed', link.id);
  }
  return image;
}

/**
 * Re-scrape a link's page for a fresh preview image and persist it.
 * Resolves to the new image URL, or null when nothing usable came back or
 * this link was already tried within the cooldown. Concurrent calls for the
 * same link share one fetch.
 */
export function refreshLinkImage(link: { id: string; url: string; image?: string }): Promise<string | null> {
  const existing = inFlight.get(link.id);
  if (existing) return existing;
  if (attempted.get(link.id)) return Promise.resolve(null);
  attempted.set(link.id, true);

  const promise = withSlot(() => doRefresh(link)).catch((e) => {
    log('[refreshLinkImage] ✗ failed for', link.id, e);
    return null;
  });
  inFlight.set(link.id, promise);
  promise.finally(() => inFlight.delete(link.id));
  return promise;
}

/**
 * Refresh every saved preview whose signed URL has expired or will within
 * 48h, oldest-expiring first, up to `limit` links or until `deadlineMs`.
 * Runs from the background task and on app foreground; throttled to once
 * per 12h unless `force` is set.
 */
export async function refreshExpiringImages(options: {
  limit?: number;
  deadlineMs?: number;
  force?: boolean;
} = {}): Promise<number> {
  const { limit = 20, deadlineMs = 25_000, force = false } = options;
  const startedAt = Date.now();

  if (!force) {
    try {
      const last = Number(await AsyncStorage.getItem(IMAGE_REFRESH_LAST_RUN_KEY));
      if (last && startedAt - last < PROACTIVE_MIN_INTERVAL_MS) return 0;
    } catch {}
  }
  try {
    await AsyncStorage.setItem(IMAGE_REFRESH_LAST_RUN_KEY, String(startedAt));
  } catch {}

  const rows = await getLinksWithImages();
  // Prefer the stored column (set at save/refresh time); a row saved before
  // this migration has it NULL, so fall back to parsing the URL directly —
  // it'll have a stored value from here on, once refreshed.
  const expiryOf = (r: { image: string; imageExpiresAt: string | null }) =>
    (r.imageExpiresAt ? Date.parse(r.imageExpiresAt) : null) ?? getImageExpiry(r.image);
  const due = rows
    .map((r) => ({ r, expiry: expiryOf(r) }))
    .filter((x): x is { r: typeof rows[number]; expiry: number } =>
      x.expiry !== null && x.expiry - startedAt <= EXPIRY_HORIZON_MS)
    .sort((a, b) => a.expiry - b.expiry)
    .slice(0, limit)
    .map((x) => x.r);
  if (due.length === 0) return 0;
  log('[refreshLinkImage] proactive:', due.length, 'expiring preview(s)');

  // MAX_CONCURRENT workers pulling from one queue, so the deadline is checked
  // when each fetch actually starts rather than all at t=0.
  let refreshed = 0;
  let next = 0;
  const worker = async () => {
    while (next < due.length && Date.now() - startedAt < deadlineMs) {
      const row = due[next++];
      const image = await refreshLinkImage(row);
      if (image && image !== row.image) refreshed++;
    }
  };
  await Promise.all(Array.from({ length: MAX_CONCURRENT }, worker));
  return refreshed;
}
