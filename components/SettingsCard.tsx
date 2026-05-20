import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  title: string;
  children: React.ReactNode;
}

export default function SettingsCard({ title, children }: Props) {
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 16 }}>
      <Text
        style={{
          fontSize: 12,
          fontWeight: '600',
          color: N.muted,
          textTransform: 'uppercase',
          letterSpacing: 0.05 * 12,
          marginBottom: 6,
          fontFamily: 'monospace',
          paddingLeft: 4,
        }}
      >
        {title}
      </Text>
      <View
        style={{
          backgroundColor: N.canvas,
          borderWidth: 1,
          borderColor: N.line2,
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        {children}
      </View>
    </View>
  );
}
