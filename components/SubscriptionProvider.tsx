// Tracks the signed-in user's LinkVerse Pro status:
//  - fetches it once via the get_my_subscription() RPC on sign-in
//  - subscribes to realtime changes on customers/subscriptions (RLS already
//    scopes these to the signed-in user, same as the sync channel) so the
//    "Get Pro" purchase made on the website reflects here without a restart
//
// No feature is gated on this yet — it's the status signal itself. Exposed
// via useSubscription() for anything (e.g. the profile screen's Pro badge)
// that wants it.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../utils/supabase';

interface SubscriptionState {
  isPro: boolean;
  status: string | null;
}

const SubscriptionContext = createContext<SubscriptionState>({ isPro: false, status: null });

const PRO_STATUSES = new Set(['active', 'trialing']);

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

    const refresh = () => {
      fetchStatus()
        .then((status) => {
          const next = { isPro: status != null && PRO_STATUSES.has(status), status };
          cachedIsPro = next.isPro;
          setState(next);
        })
        .catch(() => {});
    };

    const subscribeRealtime = (uid: string) => {
      if (channel) supabase.removeChannel(channel);
      channel = supabase
        .channel(`subscription-${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, refresh)
        .subscribe();
    };

    const onUser = (uid: string | null) => {
      if (uid === userIdRef.current) return;
      userIdRef.current = uid;
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
      if (uid) {
        refresh();
        subscribeRealtime(uid);
      } else {
        cachedIsPro = false;
        setState({ isPro: false, status: null });
      }
    };

    supabase.auth.getSession().then(({ data }) => onUser(data.session?.user?.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => onUser(session?.user?.id ?? null));

    return () => {
      sub.subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return <SubscriptionContext.Provider value={state}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription(): SubscriptionState {
  return useContext(SubscriptionContext);
}
