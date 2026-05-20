import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  children: React.ReactNode;
  isFirst?: boolean;
  isLast?: boolean;
}

export default function PropertyRow({ icon, label, children, isFirst, isLast }: Props) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: N.panel,
        borderTopLeftRadius: isFirst ? 12 : 4,
        borderTopRightRadius: isFirst ? 12 : 4,
        borderBottomLeftRadius: isLast ? 12 : 4,
        borderBottomRightRadius: isLast ? 12 : 4,
        marginBottom: 1,
      }}
    >
      <Ionicons name={icon} size={13} color={N.muted} />
      <Text
        style={{
          color: N.muted,
          minWidth: 80,
          fontFamily: 'monospace',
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
