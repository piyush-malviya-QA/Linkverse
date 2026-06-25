import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

interface Props {
  message: string;
}

export default function AlertBanner({ message }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginVertical: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: 'rgba(248,113,122,0.15)',
        borderWidth: 1,
        borderColor: 'rgba(248,113,122,0.30)',
        borderRadius: 12,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'flex-start',
      }}
    >
      <Ionicons name="warning-outline" size={16} color={T.dead} style={{ marginTop: 1 }} />
      <Text style={{ fontSize: 13, color: T.dead, flex: 1 }}>{message}</Text>
    </View>
  );
}
