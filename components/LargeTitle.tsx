import { View, Text } from 'react-native';
import { DARK, MONO } from '../constants/theme';

interface Props {
  title: string;
  subtitle?: string;
}

export default function LargeTitle({ title, subtitle }: Props) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: DARK.canvas }}>
      <Text style={{ fontSize: 33, fontWeight: '800', letterSpacing: -0.02 * 33, color: DARK.ink }}>
        {title}
      </Text>
      {subtitle && (
        <Text style={{
          fontFamily: MONO,
          fontSize: 10.5,
          color: DARK.ink3,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          marginTop: 2,
        }}>
          {subtitle}
        </Text>
      )}
    </View>
  );
}
