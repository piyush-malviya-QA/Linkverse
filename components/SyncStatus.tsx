// Shows every device that has ever synced this account, and whether each one
// looks caught up. Backed by public.device_sync_state — a heartbeat each
// device writes (via reportDeviceSynced() in utils/sync/syncEngine.ts) right
// after a clean sync cycle finishes.
//
// "Caught up" is a freshness check, not a strict timestamp comparison: we
// deliberately avoid comparing this device's clock to the server's clock for
// equality (clock skew makes that unreliable). Instead, a device counts as
// up to date if it has reported within FRESH_WINDOW_MS. A foregrounded device
// heartbeats often (realtime + a ~45s safety-net poll, see SyncProvider.tsx),
// but a backgrounded/closed one doesn't heartbeat at all, so the window is
// kept generous to avoid flagging a device that was simply put away.

import { useCallback, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../utils/supabase';
import { getAppId } from '../utils/idGenerator';
import SettingsCard from './SettingsCard';

interface DeviceSyncRow {
  device_id: string;
  device_name: string | null;
  last_synced_at: string;
}

const FRESH_WINDOW_MS = 15 * 60_000;
const UP_TO_DATE_COLOR = '#10B981';

// Phone vs. desktop glyph, inferred from the stored device name. Mobile app
// heartbeats carry an OS device name ("… iPhone") or "Linkverse app · iOS/Android";
// the extension carries "<browser> · <os>". Anything unrecognised falls back to
// a generic desktop icon.
function iconForDeviceName(name: string | null): keyof typeof Ionicons.glyphMap {
  if (name && /iphone|ipad|android|linkverse app|phone/i.test(name)) return 'phone-portrait-outline';
  return 'desktop-outline';
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const mins = Math.round((Date.now() - then) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function SyncStatus() {
  const T = useTheme();
  const { t } = useTranslation();
  const [rows, setRows] = useState<DeviceSyncRow[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [thisDeviceId, setThisDeviceId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    const id = await getAppId();
    setThisDeviceId(id);
    // RLS already scopes this to the signed-in user's own rows.
    const { data, error } = await supabase
      .from('device_sync_state')
      .select('device_id, device_name, last_synced_at')
      .order('last_synced_at', { ascending: false });
    if (error) {
      setPhase('error');
      return;
    }
    setRows((data ?? []) as DeviceSyncRow[]);
    setPhase('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SettingsCard title={t('profile.sections.syncStatus')}>
      {phase === 'loading' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
          <ActivityIndicator color={T.ink3} />
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.syncStatus.loading')}</Text>
        </View>
      )}

      {phase === 'error' && (
        <TouchableOpacity onPress={load} activeOpacity={0.7} style={{ padding: 16 }}>
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.syncStatus.error')}</Text>
        </TouchableOpacity>
      )}

      {phase === 'ready' && rows.length === 0 && (
        <View style={{ padding: 16 }}>
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.syncStatus.empty')}</Text>
        </View>
      )}

      {phase === 'ready' &&
        rows.map((r, idx) => {
          const isCurrent = r.device_id === thisDeviceId;
          const fresh = Date.now() - new Date(r.last_synced_at).getTime() < FRESH_WINDOW_MS;
          const name = r.device_name?.trim()
            || (isCurrent ? t('profile.syncStatus.thisDevice') : t('profile.syncStatus.otherDevice'));
          return (
            <View
              key={r.device_id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                minHeight: 54,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderTopColor: T.hairline,
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  backgroundColor: isCurrent ? T.violet : T.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={iconForDeviceName(r.device_name)}
                  size={17}
                  color={isCurrent ? '#fff' : T.ink3}
                />
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 14, fontWeight: '500', color: T.ink }} numberOfLines={1}>
                    {name}
                  </Text>
                  {isCurrent && (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 5,
                        backgroundColor: 'rgba(139,92,246,0.18)',
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '700', color: T.violetBright }}>
                        {t('profile.syncStatus.thisDevice')}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: fresh ? UP_TO_DATE_COLOR : T.ink3,
                    }}
                  />
                  <Text style={{ fontSize: 12, color: T.ink3 }}>
                    {fresh ? t('profile.syncStatus.upToDate') : t('profile.syncStatus.stale')}
                    {' · '}
                    {t('profile.syncStatus.synced', { time: relativeTime(r.last_synced_at) })}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
    </SettingsCard>
  );
}
