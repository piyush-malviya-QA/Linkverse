import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshLinkImage } from '../utils/refreshLinkImage';
import { getImageExpiry } from '../utils/imageExpiry';

interface RefreshableLink {
  id: string;
  url: string;
  image?: string;
  imageExpiresAt?: string;
}

interface State {
  /** Which link + stored image this state belongs to; a mismatch means the
   * link or its stored image changed and the chain starts over. */
  key: string;
  override: string | null;
  failed: boolean;
}

/** Prefer the stored column (set at save/refresh time — utils/analyzeLink.ts,
 * utils/refreshLinkImage.ts). A row saved before that column existed has it
 * unset, so fall back to parsing `image` directly; it gets a stored value
 * the next time it's refreshed. */
function isExpired(link: RefreshableLink): boolean {
  if (!link.image) return false;
  const expiry = link.imageExpiresAt ? Date.parse(link.imageExpiresAt) : getImageExpiry(link.image);
  return expiry !== null && !isNaN(expiry) && expiry <= Date.now();
}

/**
 * A link's preview image that heals itself when its signed CDN URL has
 * expired. Pass the returned `onError` to <Image onError>. Fallback chain:
 *   1. the stored `link.image`
 *   2. a fresh image re-scraped from the page (utils/refreshLinkImage.ts,
 *      which also saves the new URL + its expiry to the DB and syncs both)
 *   3. `uri: null` so the caller can show its own fallback (the favicon)
 * A stored URL whose signature has already expired skips step 1, since it
 * would only 403.
 */
export function useRefreshableImage(link: RefreshableLink | null | undefined): {
  uri: string | null;
  onError: () => void;
} {
  const id = link?.id;
  const url = link?.url;
  const image = link?.image;
  const key = `${id}|${image}`;
  const expired = link ? isExpired(link) : false;

  const [state, setState] = useState<State>({ key, override: null, failed: false });
  const current = state.key === key ? state : { key, override: null, failed: false };

  const refreshedFor = useRef<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const onError = useCallback(async () => {
    if (!id || !url) return;
    if (refreshedFor.current === key) {
      if (mounted.current) setState({ key, override: null, failed: true });
      return;
    }
    refreshedFor.current = key;

    const fresh = await refreshLinkImage({ id, url, image });
    if (!mounted.current) return;
    setState({ key, override: fresh && fresh !== image ? fresh : null, failed: !fresh || fresh === image });
  }, [id, url, image, key]);

  // Already-expired signature: go straight to the refresh instead of waiting
  // for the 403.
  useEffect(() => {
    if (expired) onError();
  }, [expired, onError]);

  if (!image || current.failed) return { uri: null, onError };
  return { uri: current.override ?? (expired ? null : image), onError };
}
