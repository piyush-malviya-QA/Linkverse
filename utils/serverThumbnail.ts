import { supabase } from './supabase';
import { TTLCache } from './cache';
import { getCachedIsPro } from '../components/SubscriptionProvider';
import { log } from './sentry';

/**
 * Server-side re-hosted thumbnails (supabase/functions/refresh-thumbnails).
 * OFF until the server side is switched on: set the THUMBNAILS_ENABLED
 * function secret, schedule the cron in
 * supabase/migrations/20260926000000_link_thumbnails.sql, then flip this (and
 * the extension's copy in extension/src/shared/supabaseConfig.ts).
 */
export const SERVER_THUMBNAILS_ENABLED = false;

const SIGNED_URL_TTL_S = 7 * 24 * 60 * 60;
// Hold a signed URL for well under its own lifetime so a cached one never
// outlives its signature.
const cache = new TTLCache<string | null>(6 * 60 * 60 * 1000, 500);

/** Signed URL of the server's permanent copy of this link's preview image,
 * or null when the feature is off, the user isn't a signed-in Pro user, or
 * the server hasn't re-hosted this link. Last resort after the client-side
 * re-scrape in utils/refreshLinkImage.ts has failed. */
export async function getServerThumbnail(linkId: string): Promise<string | null> {
  if (!SERVER_THUMBNAILS_ENABLED || !getCachedIsPro()) return null;

  const cached = cache.get(linkId);
  if (cached !== undefined) return cached;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;

    const { data: row } = await supabase
      .from('link_thumbnails')
      .select('storage_path')
      .eq('user_id', session.user.id)
      .eq('link_id', linkId)
      .eq('status', 'ok')
      .maybeSingle();

    let signedUrl: string | null = null;
    if (row?.storage_path) {
      const { data } = await supabase.storage
        .from('thumbnails')
        .createSignedUrl(row.storage_path, SIGNED_URL_TTL_S);
      signedUrl = data?.signedUrl ?? null;
    }
    cache.set(linkId, signedUrl);
    return signedUrl;
  } catch (e) {
    log('[serverThumbnail] lookup failed:', e);
    return null;
  }
}
