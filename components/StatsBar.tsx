import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Stat {
  label: string;
  value: string;
}

interface Props {
  stats: Stat[];
}

export default function StatsBar({ stats }: Props) {
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: N.panel,
        borderRadius: 12,
        flexDirection: 'row',
      }}
    >
      {stats.map((stat, index) => (
        <View
          key={stat.label}
          style={{
            flex: 1,
            alignItems: 'center',
            borderRightWidth: index < stats.length - 1 ? 1 : 0,
            borderRightColor: N.line2,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: '700', color: N.text, letterSpacing: -0.02 * 18 }}>
            {stat.value}
          </Text>
          <Text style={{ fontSize: 11, color: N.muted, marginTop: 1 }}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}
