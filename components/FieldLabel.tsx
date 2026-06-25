import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
}

export default function FieldLabel({ icon, label }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
      }}
    >
      {icon && <Ionicons name={icon} size={13} color={T.ink3} />}
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          color: T.ink3,
          textTransform: 'uppercase',
          letterSpacing: 0.07 * 11,
          fontFamily: MONO,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
