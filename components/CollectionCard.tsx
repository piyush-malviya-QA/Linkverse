import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

interface Props {
  name: string;
  count: number;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  onPress: () => void;
}

export default function CollectionCard({ name, count, icon, iconBg, iconColor, onPress }: Props) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        backgroundColor: N.canvas,
        borderWidth: 1,
        borderColor: N.line2,
        borderRadius: 12,
        padding: 14,
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          backgroundColor: iconBg,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 2,
        }}
      >
        <Ionicons name={icon} size={16} color={iconColor} />
      </View>
      <Text style={{ fontSize: 14, fontWeight: '600', color: N.text }}>{name}</Text>
      <Text style={{ fontSize: 12, color: N.muted, fontFamily: 'monospace' }}>{count} links</Text>
    </TouchableOpacity>
  );
}
