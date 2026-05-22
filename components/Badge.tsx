import { View, Text } from 'react-native';
import { N, MONO } from '../constants/theme';
import { useTranslation } from 'react-i18next';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
}

const STATUS_KEYS: Record<string, string> = {
  alive: 'links.statusBadges.alive',
  dead: 'links.statusBadges.dead',
  unknown: 'links.statusBadges.unknown',
};

const STYLES = {
  alive: { bg: N.greenSoft, fg: '#14532D' },
  dead: { bg: N.redSoft, fg: '#7F1D1D' },
  unknown: { bg: N.panel2, fg: N.text2 },
};

export default function Badge({ status }: Props) {
  const { t } = useTranslation();
  const s = STYLES[status] || STYLES.unknown;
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
        {t(STATUS_KEYS[status] || STATUS_KEYS.unknown)}
      </Text>
    </View>
  );
}
