import { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../utils/supabase';
import SettingsCard from './SettingsCard';

// One row returned by the public.get_account_sessions() RPC — an active GoTrue
// auth session for the signed-in user (the function scopes rows to auth.uid()).
interface SessionRow {
  id: string;
  created_at: string | null;
  updated_at: string | null;
  not_after: string | null;
  user_agent: string | null;
  ip: string | null;
  aal: string | null;
}

// Minimal base64url decoder (Hermes has no guaranteed atob). Used to read the
// `session_id` claim from the current access token so we can flag "this device".
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(part.length + ((4 - (part.length % 4)) % 4), '=');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let str = '';
    let buffer = 0;
    let bits = 0;
    for (const c of b64) {
      if (c === '=') break;
      const idx = chars.indexOf(c);
      if (idx === -1) continue;
      buffer = (buffer << 6) | idx;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        str += String.fromCharCode((buffer >> bits) & 0xff);
      }
    }
    // str is UTF-8 bytes as a binary string; decode to JSON.
    const json = decodeURIComponent(
      str
        .split('')
        .map((ch) => '%' + ('00' + ch.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function relativeTime(iso: string | null): string {
  if (!iso) return '';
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

function describeDevice(ua: string | null): { label: string; icon: keyof typeof Ionicons.glyphMap } {
  if (!ua) return { label: 'Unknown device', icon: 'help-circle-outline' };
  if (/expo|okhttp|linkverse|react-native|darwin|cfnetwork/i.test(ua)) {
    // React Native's networking stack differs by platform: iOS goes through
    // NSURLSession, whose UA carries "CFNetwork"/"Darwin"; Android goes
    // through OkHttp, whose default UA is just "okhttp/4.x" with no OS token
    // at all. So iOS must be detected explicitly -- defaulting to iOS here
    // would (and did) mislabel every Android session.
    if (/darwin|cfnetwork/i.test(ua)) return { label: 'Linkverse app · iOS', icon: 'phone-portrait-outline' };
    return { label: 'Linkverse app · Android', icon: 'phone-portrait-outline' };
  }
  const browser = /edg/i.test(ua)
    ? 'Edge'
    : /chrome|crios/i.test(ua)
      ? 'Chrome'
      : /firefox|fxios/i.test(ua)
        ? 'Firefox'
        : /safari/i.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /windows/i.test(ua)
    ? 'Windows'
    : /mac os|macintosh/i.test(ua)
      ? 'macOS'
      : /android/i.test(ua)
        ? 'Android'
        : /iphone|ipad|ios/i.test(ua)
          ? 'iOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : '';
  return { label: os ? `${browser} · ${os}` : browser, icon: 'desktop-outline' };
}

export default function ActiveSessions() {
  const T = useTheme();
  const { t } = useTranslation();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [thisSessionId, setThisSessionId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    setThisSessionId(token ? ((decodeJwtPayload(token)?.session_id as string) ?? null) : null);
    const { data, error } = await supabase.rpc('get_account_sessions');
    if (error) {
      setPhase('error');
      return;
    }
    setSessions((data ?? []) as SessionRow[]);
    setPhase('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = useCallback(async (id: string) => {
    setRevokingId(id);
    const { error } = await supabase.rpc('revoke_account_session', { p_session_id: id });
    setRevokingId(null);
    if (!error) setSessions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  return (
    <SettingsCard title={t('profile.sections.sessions')}>
      {phase === 'loading' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
          <ActivityIndicator color={T.ink3} />
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.sessions.loading')}</Text>
        </View>
      )}

      {phase === 'error' && (
        <TouchableOpacity onPress={load} activeOpacity={0.7} style={{ padding: 16 }}>
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.sessions.error')}</Text>
        </TouchableOpacity>
      )}

      {phase === 'ready' && sessions.length === 0 && (
        <View style={{ padding: 16 }}>
          <Text style={{ fontSize: 13, color: T.ink3 }}>{t('profile.sessions.empty')}</Text>
        </View>
      )}

      {phase === 'ready' &&
        sessions.map((s, idx) => {
          const isCurrent = thisSessionId != null && s.id === thisSessionId;
          const { label, icon } = describeDevice(s.user_agent);
          const when = relativeTime(s.updated_at) || relativeTime(s.created_at);
          return (
            <View
              key={s.id}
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
                <Ionicons name={icon} size={17} color={isCurrent ? '#fff' : T.ink3} />
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 14, fontWeight: '500', color: T.ink }}>{label}</Text>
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
                        {t('profile.sessions.thisDevice')}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontSize: 12, color: T.ink3, marginTop: 1 }}>
                  {s.ip ? `${s.ip} · ` : ''}
                  {t('profile.sessions.active', { time: when })}
                </Text>
              </View>

              {isCurrent ? (
                <Text style={{ fontSize: 12, color: T.ink3 }}>{t('profile.sessions.current')}</Text>
              ) : (
                <TouchableOpacity
                  onPress={() => handleRevoke(s.id)}
                  disabled={revokingId === s.id}
                  activeOpacity={0.7}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {revokingId === s.id ? (
                    <ActivityIndicator color={T.dead} size="small" />
                  ) : (
                    <Text style={{ fontSize: 13, fontWeight: '500', color: T.dead }}>
                      {t('profile.sessions.signOutSession')}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })}
    </SettingsCard>
  );
}
