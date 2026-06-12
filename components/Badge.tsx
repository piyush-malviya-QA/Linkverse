import { View, Text } from 'react-native';
import { MONO } from '../constants/theme';
import { useTranslation } from 'react-i18next';
import type { Link } from '../interfaces/interfaces';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
  errorDetail?: Link['errorDetail'];
}

const STATUS_KEYS: Record<string, string> = {
  alive: 'links.statusBadges.alive',
  dead: 'links.statusBadges.dead',
};

const ERROR_KEYS: Record<string, string> = {
  auth_gated: 'links.statusBadges.authGated',
  bot_blocked: 'links.statusBadges.botBlocked',
  rate_limited: 'links.statusBadges.rateLimited',
  bad_request: 'links.statusBadges.badRequest',
  timeout: 'links.statusBadges.timedOut',
  connection_failed: 'links.statusBadges.connectionFailed',
};

const STYLES = {
  alive: { bg: 'rgba(52,211,153,0.15)', fg: '#34D399' },
  dead: { bg: 'rgba(248,113,122,0.15)', fg: '#F8717A' },
  unknown: { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
};

const ERROR_STYLES: Record<string, { bg: string; fg: string }> = {
  auth_gated: { bg: 'rgba(251,191,36,0.15)', fg: '#FBBF24' },
  bot_blocked: { bg: 'rgba(248,113,122,0.15)', fg: '#F8717A' },
  rate_limited: { bg: 'rgba(251,191,36,0.15)', fg: '#FBBF24' },
  bad_request: { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
  timeout: { bg: 'rgba(251,191,36,0.12)', fg: '#FBBF24' },
  connection_failed: { bg: 'rgba(248,113,122,0.15)', fg: '#F8717A' },
};

export default function Badge({ status, errorDetail }: Props) {
  const { t } = useTranslation();
  const s = status !== 'unknown'
    ? STYLES[status] || STYLES.unknown
    : (errorDetail ? ERROR_STYLES[errorDetail] : STYLES.unknown) || STYLES.unknown;

  const label = status !== 'unknown'
    ? t(STATUS_KEYS[status] || STATUS_KEYS.alive)
    : t(ERROR_KEYS[errorDetail || ''] || 'links.statusBadges.unknown');

  return (
    <View
      style={{
        height: 20,
        paddingHorizontal: 7,
        borderRadius: 4,
        backgroundColor: s.bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '500', color: s.fg, fontFamily: MONO }}>
        {label}
      </Text>
    </View>
  );
}
