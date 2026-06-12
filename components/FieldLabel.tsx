import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK, MONO } from '../constants/theme';

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
}

export default function FieldLabel({ icon, label }: Props) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
      }}
    >
      {icon && <Ionicons name={icon} size={13} color={DARK.ink3} />}
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          color: DARK.ink3,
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
