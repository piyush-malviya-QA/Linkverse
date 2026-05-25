import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

interface Props {
  message: string;
}

export default function AlertBanner({ message }: Props) {
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginVertical: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: N.redSoft,
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'flex-start',
      }}
    >
      <Ionicons name="warning-outline" size={16} color="#7F1D1D" style={{ marginTop: 1 }} />
      <Text style={{ fontSize: 13, color: '#7F1D1D', flex: 1 }}>{message}</Text>
    </View>
  );
}
