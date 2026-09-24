// Small header affordance that reflects the live cross-device sync state and
// lets the user force a sync by tapping. State comes from the sync engine's
// pub/sub (subscribeSyncState) so it stays in step with realtime/foreground/
// interval-driven syncs without any polling.
//
// Sync is Pro-only: on Free (or before the storage notice is accepted) there
// is nothing to show, so the icon isn't rendered at all.

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { getSyncState, subscribeSyncState, syncNow, type SyncState } from '../utils/sync/syncEngine';
import { isSyncAllowed } from '../utils/sync/syncAccess';
import { useSyncAccess } from './SubscriptionProvider';

const UP_TO_DATE_COLOR = '#10B981';

export default function SyncIndicator() {
  const T = useTheme();
  const [state, setState] = useState<SyncState>(getSyncState());
  const spin = useRef(new Animated.Value(0)).current;
  const access = useSyncAccess();
  const syncing = isSyncAllowed(access?.userId);

  useEffect(() => subscribeSyncState(setState), []);

  // Spin the icon only while a sync is in flight.
  useEffect(() => {
    if (state !== 'syncing') {
      spin.stopAnimation();
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [state, spin]);

  if (!syncing || state === 'off') return null;

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const { icon, color } =
    state === 'syncing'
      ? { icon: 'sync-outline' as const, color: T.ink3 }
      : state === 'error'
        ? { icon: 'cloud-offline-outline' as const, color: T.dead }
        : { icon: 'cloud-done-outline' as const, color: UP_TO_DATE_COLOR };

  return (
    <TouchableOpacity
      onPress={() => syncNow().catch(() => {})}
      disabled={state === 'syncing'}
      activeOpacity={0.6}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel="Sync status"
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons name={icon} size={22} color={color} />
      </Animated.View>
    </TouchableOpacity>
  );
}
