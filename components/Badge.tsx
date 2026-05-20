import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
}

const STYLES = {
  alive: { bg: N.greenSoft, fg: '#14532D' },
  dead: { bg: N.redSoft, fg: '#7F1D1D' },
  unknown: { bg: N.panel2, fg: N.text2 },
};

export default function Badge({ status }: Props) {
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
      <Text style={{ fontSize: 11, fontWeight: '500', color: s.fg, fontFamily: 'monospace' }}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Text>
    </View>
  );
}
