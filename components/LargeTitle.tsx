import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  title: string;
  subtitle?: string;
}

export default function LargeTitle({ title, subtitle }: Props) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: N.canvas }}>
      <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.03 * 28, color: N.text }}>
        {title}
      </Text>
      {subtitle && (
        <Text style={{ fontSize: 13, color: N.muted, marginTop: 2 }}>{subtitle}</Text>
      )}
    </View>
  );
}
