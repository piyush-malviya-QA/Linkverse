import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK } from '../constants/theme';

interface Props {
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}

export default function FAB({ onPress, icon = 'add' }: Props) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: DARK.violet,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: 'rgba(139,92,246,0.4)',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 1,
        shadowRadius: 16,
        elevation: 6,
      }}
    >
      <Ionicons name={icon} size={22} color="#fff" />
    </TouchableOpacity>
  );
}
