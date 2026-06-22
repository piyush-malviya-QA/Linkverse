import { View, Text } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface Props {
  emoji: string;
  title: string;
  subtitle: string;
}

export default function EmptyState({ emoji, title, subtitle }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
        paddingVertical: 40,
        gap: 8,
      }}
    >
      <Text style={{ fontSize: 40, marginBottom: 6 }}>{emoji}</Text>
      <Text style={{ fontSize: 16, fontWeight: '700', color: T.ink }}>{title}</Text>
      <Text style={{ fontSize: 14, color: T.ink3, lineHeight: 21, textAlign: 'center' }}>
        {subtitle}
      </Text>
    </View>
  );
}
