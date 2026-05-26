import { View, Text } from 'react-native';
import { N, MONO } from '../constants/theme';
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
  alive: { bg: N.greenSoft, fg: '#14532D' },
  dead: { bg: N.redSoft, fg: '#7F1D1D' },
  unknown: { bg: N.panel2, fg: N.text2 },
};

const ERROR_STYLES: Record<string, { bg: string; fg: string }> = {
  auth_gated: { bg: N.amberSoft, fg: '#92400E' },
  bot_blocked: { bg: N.redSoft, fg: '#7F1D1D' },
  rate_limited: { bg: N.amberSoft, fg: '#92400E' },
  bad_request: { bg: N.panel2, fg: N.text2 },
  timeout: { bg: N.orangeSoft, fg: '#9A3412' },
  connection_failed: { bg: N.redSoft, fg: '#7F1D1D' },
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
