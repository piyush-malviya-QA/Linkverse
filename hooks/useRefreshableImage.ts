import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshLinkImage } from '../utils/refreshLinkImage';
import { getServerThumbnail } from '../utils/serverThumbnail';
import { isImageExpiringSoon } from '../utils/imageExpiry';

interface RefreshableLink {
  id: string;
  url: string;
  image?: string;
}

type Stage = 'original' | 'refreshed' | 'server';

interface State {
  /** Which link + stored image this state belongs to; a mismatch means the
   * link or its stored image changed and the chain starts over. */
  key: string;
  override: string | null;
  failed: boolean;
}

/**
 * A link's preview image that heals itself when its signed CDN URL has
 * expired. Pass the returned `onError` to <Image onError>. Fallback chain:
 *   1. the stored `link.image`
 *   2. a fresh image re-scraped from the page (utils/refreshLinkImage.ts,
 *      which also saves it to the DB and syncs it)
 *   3. the server's re-hosted copy (utils/serverThumbnail.ts; off by default)
 *   4. `uri: null` so the caller can show its own fallback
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
  const expired = isImageExpiringSoon(image, 0);

  const [state, setState] = useState<State>({ key, override: null, failed: false });
  const current = state.key === key ? state : { key, override: null, failed: false };

  const stage = useRef<{ key: string; stage: Stage }>({ key, stage: 'original' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const onError = useCallback(async () => {
    if (!id || !url) return;
    if (stage.current.key !== key) stage.current = { key, stage: 'original' };
    const from = stage.current.stage;
    const settle = (next: Partial<State>) => {
      if (mounted.current) setState({ key, override: null, failed: false, ...next });
    };

    if (from === 'original') {
      stage.current.stage = 'refreshed';
      const fresh = await refreshLinkImage({ id, url, image });
      if (fresh && fresh !== image) return settle({ override: fresh });
    }

    if (from !== 'server') {
      stage.current.stage = 'server';
      const serverUri = await getServerThumbnail(id);
      if (serverUri) return settle({ override: serverUri });
    }

    settle({ failed: true });
  }, [id, url, image, key]);

  // Already-expired signature: go straight to the refresh instead of waiting
  // for the 403.
  useEffect(() => {
    if (expired) onError();
  }, [expired, onError]);

  if (!image || current.failed) return { uri: null, onError };
  return { uri: current.override ?? (expired ? null : image), onError };
}
