import { View, Text } from 'react-native';
import { tagColor } from '../constants/theme';

interface Props {
  label: string;
}

export default function TagChip({ label }: Props) {
  const colors = tagColor(label);
  return (
    <View
      style={{
        height: 18,
        paddingHorizontal: 6,
        borderRadius: 4,
        backgroundColor: colors.bg,
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '500', color: colors.fg, fontFamily: 'monospace' }}>
        {label}
      </Text>
    </View>
  );
}
