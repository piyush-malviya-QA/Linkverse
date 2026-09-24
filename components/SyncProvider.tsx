// Drives cross-device sync on mobile:
//  - watches the Supabase session
//  - runs a pull/push cycle on sign-in, on app foreground, on realtime
//    reconnect, and on a long-interval safety net
//  - subscribes to realtime row changes for the signed-in user, applying
//    each changed row directly instead of re-pulling the whole table
//
// No passphrase / client-side key: rows are stored server-side and kept private
// by the Supabase database's row-level security. Renders nothing.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { REALTIME_SUBSCRIBE_STATES, type RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { supabase } from '../utils/supabase';
import { runSync, applyRealtimeRow, getRetryDelayMs, type Table } from '../utils/sync/syncEngine';
import { setOutboxPushHandler } from '../utils/db';
import { useSubscription } from './SubscriptionProvider';

// Safety-net timer, not the primary sync path: realtime, foreground and
// reconnect cover the real gaps. While the realtime channel is healthy it only
// needs to catch a silently stalled stream; while it's down it is the only
// catch-up, so it runs often. Never sooner than the failure backoff.
const SAFETY_NET_REALTIME_UP_MS = 5 * 60_000;
const SAFETY_NET_REALTIME_DOWN_MS = 45_000;

export function SyncProvider() {
  const { isPro } = useSubscription();
  const userIdRef = useRef<string | null>(null);
  const isProRef = useRef(isPro);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeUpRef = useRef(false);
  // Set inside the main effect below; the isPro-change effect calls through
  // this so an upgrade/downgrade mid-session starts or stops sync immediately
  // without requiring a sign-out/sign-in cycle.
  const reevaluateRef = useRef<() => void>(() => {});

  useEffect(() => {
    // Push local edits/deletes promptly. db.ts enqueues them to the outbox and
    // calls this (debounced); we run a full sync for the current user so the
    // change reaches other devices in ~1s instead of waiting on the interval.
    // Pro-only: a free user's local edit should never trigger a network sync.
    setOutboxPushHandler(() => {
      const uid = userIdRef.current;
      if (uid && isProRef.current) runSync(uid).catch(() => {});
    });

    const stopLoop = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const scheduleNext = (uid: string) => {
      stopLoop();
      // Channel teardown on sign-out reports CLOSED; don't revive a loop for a
      // user who is no longer signed in.
      if (userIdRef.current !== uid) return;
      const base = realtimeUpRef.current ? SAFETY_NET_REALTIME_UP_MS : SAFETY_NET_REALTIME_DOWN_MS;
      timerRef.current = setTimeout(() => {
        runSync(uid).catch(() => {}).finally(() => scheduleNext(uid));
      }, Math.max(base, getRetryDelayMs()));
    };

    const startLoop = (uid: string) => {
      stopLoop();
      runSync(uid).catch(() => {});
      scheduleNext(uid);
    };

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let debounce: ReturnType<typeof setTimeout> | null = null;

    const teardownChannel = () => {
      if (debounce) { clearTimeout(debounce); debounce = null; }
      if (channel) { supabase.removeChannel(channel); channel = null; }
    };

    const subscribeRealtime = (uid: string) => {
      teardownChannel();

      // Full resync fallback — used for DELETE events (no row payload to
      // apply directly) and if applying a row directly ever fails.
      const fullResync = () => {
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => runSync(uid).catch(() => {}), 600);
      };

      // The event carries the changed row itself, so apply it straight to
      // SQLite instead of re-pulling the whole table over the network.
      const handleChange = (table: Table) => (payload: RealtimePostgresChangesPayload<any>) => {
        if (payload.eventType === 'DELETE') {
          // Hard deletes (rare — this app normally soft-deletes via a
          // deleted_at tombstone) carry no `data` payload to apply. Fall
          // back to a full pull.
          fullResync();
          return;
        }
        const row = payload.new as { id: string; data: unknown; updated_at: string; deleted_at: string | null; edited_at?: string | null };
        applyRealtimeRow(table, row).catch(fullResync);
      };

      // Tracks whether the channel has ever dropped, so we only fire an
      // extra resync on a genuine reconnect — not on the very first
      // subscribe (startLoop() already synced once for that case).
      let hadDrop = false;

      // RLS scopes the stream to the user's own rows.
      channel = supabase
        .channel(`sync-${uid}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'links', filter: `user_id=eq.${uid}` },
          handleChange('links'),
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'collections', filter: `user_id=eq.${uid}` },
          handleChange('collections'),
        )
        .subscribe((status) => {
          if (
            status === REALTIME_SUBSCRIBE_STATES.CHANNEL_ERROR ||
            status === REALTIME_SUBSCRIBE_STATES.TIMED_OUT ||
            status === REALTIME_SUBSCRIBE_STATES.CLOSED
          ) {
            hadDrop = true;
            realtimeUpRef.current = false;
            scheduleNext(uid);
          } else if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
            realtimeUpRef.current = true;
            if (!hadDrop) return;
            // Reconnected after a drop — catch up on whatever we missed
            // while disconnected, right away instead of waiting on the
            // safety-net timer.
            hadDrop = false;
            runSync(uid).catch(() => {});
          }
        });
    };

    const onUser = (uid: string | null) => {
      if (uid === userIdRef.current) return;
      userIdRef.current = uid;
      stopLoop();
      teardownChannel();
      if (uid && isProRef.current) {
        startLoop(uid);
        subscribeRealtime(uid);
      }
    };

    // Re-evaluate start/stop for the current user without treating it as a
    // "new" user (onUser no-ops when uid is unchanged) — used when isPro
    // flips while already signed in.
    reevaluateRef.current = () => {
      const uid = userIdRef.current;
      stopLoop();
      teardownChannel();
      if (uid && isProRef.current) {
        startLoop(uid);
        subscribeRealtime(uid);
      }
    };

    // Authorize the Realtime socket with the user's access token. Without this,
    // the socket connects as the anon role and RLS-filtered postgres_changes can
    // be dropped or lag; with it, foreground realtime is delivered promptly so
    // two open devices update near-instantly (and we never need a push wake for
    // the both-foreground case). Re-applied on every token refresh.
    const applyRealtimeAuth = (token: string | null) => {
      supabase.realtime.setAuth(token ?? undefined);
    };

    supabase.auth.getSession().then(({ data }) => {
      applyRealtimeAuth(data.session?.access_token ?? null);
      onUser(data.session?.user?.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      applyRealtimeAuth(session?.access_token ?? null);
      onUser(session?.user?.id ?? null);
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      const uid = userIdRef.current;
      if (state === 'active' && uid && isProRef.current) runSync(uid).catch(() => {});
    });

    return () => {
      setOutboxPushHandler(null);
      sub.subscription.unsubscribe();
      appStateSub.remove();
      teardownChannel();
      stopLoop();
    };
  }, []);

  // Starts/stops sync immediately on upgrade/downgrade while already signed
  // in, without touching local SQLite data — only the loop/channel are
  // affected, so local read/write functionality is unaffected either way.
  useEffect(() => {
    isProRef.current = isPro;
    reevaluateRef.current();
  }, [isPro]);

  return null;
}
