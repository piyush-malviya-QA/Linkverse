import { View, Text } from 'react-native';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  title: string;
  subtitle?: string;
}

export default function LargeTitle({ title, subtitle }: Props) {
  const T = useTheme();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: T.canvas }}>
      <Text style={{ fontSize: 33, fontWeight: '800', letterSpacing: -0.02 * 33, color: T.ink }}>
        {title}
      </Text>
      {subtitle && (
        <Text style={{
          fontFamily: MONO,
          fontSize: 10.5,
          color: T.ink3,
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
