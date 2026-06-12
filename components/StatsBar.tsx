import { View, Text } from 'react-native';
import { DARK, MONO } from '../constants/theme';

interface Stat { label: string; value: string; danger?: boolean; }
interface Props { stats: Stat[]; }

export default function StatsBar({ stats }: Props) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 2, marginVertical: 4 }}>
      {stats.map(stat => (
        <View key={stat.label} style={{
          flex: 1,
          backgroundColor: DARK.surface,
          borderWidth: 1,
          borderColor: DARK.hairline,
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 6,
          alignItems: 'center',
        }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: stat.danger ? DARK.dead : DARK.ink, letterSpacing: -0.38 }}>
            {stat.value}
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: 1.4, textTransform: 'uppercase', color: DARK.ink3, marginTop: 2 }}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
