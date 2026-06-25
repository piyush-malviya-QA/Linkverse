import { View, Text } from 'react-native';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  title: string;
  children: React.ReactNode;
}

export default function SettingsCard({ title, children }: Props) {
  const T = useTheme();
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 16 }}>
      <Text
        style={{
          fontSize: 10, fontWeight: '600', color: T.ink3,
          textTransform: 'uppercase', letterSpacing: 1.4,
          marginBottom: 8, fontFamily: MONO, paddingLeft: 4,
        }}
      >
        {title}
      </Text>
      <View
        style={{
          backgroundColor: T.surface,
          borderWidth: 1, borderColor: T.hairline,
          borderRadius: 14, overflow: 'hidden',
        }}
      >
        {children}
      </View>
    </View>
  );
}
