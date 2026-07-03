import { ReactNode } from 'react';
import { View, Text } from 'react-native';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  title: string;
  subtitle?: string;
  // Optional element pinned to the trailing edge of the title row (e.g. a sync
  // status indicator).
  right?: ReactNode;
}

export default function LargeTitle({ title, subtitle, right }: Props) {
  const T = useTheme();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: T.canvas }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text style={{ fontSize: 33, fontWeight: '800', letterSpacing: -0.02 * 33, color: T.ink, flexShrink: 1 }}>
          {title}
        </Text>
        {right}
      </View>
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
