import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK } from '../constants/theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  color?: string;
}

export default function NavIconButton({ icon, onPress, color = DARK.ink2 }: Props) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={20} color={color} />
    </TouchableOpacity>
  );
}
