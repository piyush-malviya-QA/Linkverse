import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  color?: string;
}

export default function NavIconButton({ icon, onPress, color }: Props) {
  const T = useTheme();
  const resolvedColor = color ?? T.ink2;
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
      <Ionicons name={icon} size={20} color={resolvedColor} />
    </TouchableOpacity>
  );
}
