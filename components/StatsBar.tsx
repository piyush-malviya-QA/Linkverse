import { View, Text } from 'react-native';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Stat { label: string; value: string; danger?: boolean; }
interface Props { stats: Stat[]; }

export default function StatsBar({ stats }: Props) {
  const T = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 2, marginVertical: 4 }}>
      {stats.map(stat => (
        <View key={stat.label} style={{
          flex: 1,
          backgroundColor: T.surface,
          borderWidth: 1,
          borderColor: T.hairline,
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 6,
          alignItems: 'center',
        }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: stat.danger ? T.dead : T.ink, letterSpacing: -0.38 }}>
            {stat.value}
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: 1.4, textTransform: 'uppercase', color: T.ink3, marginTop: 2 }}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
