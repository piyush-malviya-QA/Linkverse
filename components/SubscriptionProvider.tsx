// Tracks the signed-in user's LinkVerse Pro status and sync access:
//  - fetches both on sign-in (get_my_subscription + get_sync_access RPCs, reads)
//  - subscribes to realtime changes on customers/subscriptions/pro_grants
//    (RLS already scopes these to the signed-in user) so a "Get Pro" purchase
//    made on the website, a manual grant, or a lapse reflects here without a
//    restart. A grant's expiry has no event; the foreground re-check and the
//    server's 42501 cover it.
//  - re-checks when the app returns to the foreground (throttled)
//
// Sync is gated on this: SyncProvider and the sync engine read the access
// state from utils/sync/syncAccess, which this provider keeps fresh.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../utils/supabase';
import {
  clearSyncAccess,
  getSyncAccess,
  refreshSyncAccess,
  subscribeSyncAccess,
  type SyncAccess,
} from '../utils/sync/syncAccess';

interface SubscriptionState {
  isPro: boolean;
  status: string | null;
}

const SubscriptionContext = createContext<SubscriptionState>({ isPro: false, status: null });

const PRO_STATUSES = new Set(['active', 'trialing']);
const FOREGROUND_RECHECK_MS = 5 * 60_000;

// Mirrors the context's `isPro` for call sites that aren't React components
// (background task, notification scheduler, sync engine) and so can't use
// useSubscription()/useContext.
let cachedIsPro = false;

export function getCachedIsPro(): boolean {
  return cachedIsPro;
}

async function fetchStatus(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_subscription');
  if (error || !data || data.length === 0) return null;
  return (data[0] as { subscription_status: string | null }).subscription_status ?? null;
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SubscriptionState>({ isPro: false, status: null });
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let lastRefreshAt = 0;

    const refresh = () => {
      const uid = userIdRef.current;
      if (!uid) return;
      lastRefreshAt = Date.now();
      fetchStatus()
        .then((status) => {
          if (userIdRef.current !== uid) return;
          const next = { isPro: status != null && PRO_STATUSES.has(status), status };
          cachedIsPro = next.isPro;
          setState(next);
        })
        .catch(() => {});
      refreshSyncAccess(uid).catch(() => {});
    };

    const subscribeRealtime = (uid: string) => {
      if (channel) supabase.removeChannel(channel);
      channel = supabase
        .channel(`subscription-${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'pro_grants' }, refresh)
        .subscribe();
    };

    const onUser = (uid: string | null) => {
      if (uid === userIdRef.current) return;
      userIdRef.current = uid;
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
      clearSyncAccess();
      cachedIsPro = false;
      setState({ isPro: false, status: null });
      if (uid) {
        refresh();
        subscribeRealtime(uid);
      }
    };

    supabase.auth.getSession().then(({ data }) => onUser(data.session?.user?.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => onUser(session?.user?.id ?? null));

    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && Date.now() - lastRefreshAt > FOREGROUND_RECHECK_MS) refresh();
    });

    return () => {
      sub.subscription.unsubscribe();
      appStateSub.remove();
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return <SubscriptionContext.Provider value={state}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription(): SubscriptionState {
  return useContext(SubscriptionContext);
}

/** Live sync access for the signed-in user (null while unknown / signed out). */
export function useSyncAccess(): SyncAccess | null {
  const [access, setAccess] = useState<SyncAccess | null>(getSyncAccess());
  useEffect(() => subscribeSyncAccess(setAccess), []);
  return access;
}
