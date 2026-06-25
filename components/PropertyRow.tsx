import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  children: React.ReactNode;
  isFirst?: boolean;
  isLast?: boolean;
}

export default function PropertyRow({ icon, label, children, isFirst, isLast }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: T.surface,
        borderTopLeftRadius: isFirst ? 12 : 4,
        borderTopRightRadius: isFirst ? 12 : 4,
        borderBottomLeftRadius: isLast ? 12 : 4,
        borderBottomRightRadius: isLast ? 12 : 4,
        marginBottom: 1,
      }}
    >
      <Ionicons name={icon} size={13} color={T.ink3} />
      <Text
        style={{
          color: T.ink3,
          minWidth: 80,
          fontFamily: MONO,
          fontSize: 12,
        }}
      >
        {label}
      </Text>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {children}
      </View>
    </View>
  );
}
