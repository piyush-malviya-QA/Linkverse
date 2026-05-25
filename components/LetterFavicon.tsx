import { View, Text } from 'react-native';
import { letterColor } from '../constants/theme';

interface Props {
  domain: string;
  size?: number;
}

export default function LetterFavicon({ domain, size = 36 }: Props) {
  const letter = domain?.charAt(0).toUpperCase() || '?';
  const colors = letterColor(domain || '');
  const borderRadius = Math.round(size * 0.278);
  const fontSize = Math.round(size * 0.417);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize, fontWeight: '700', color: colors.fg }}>{letter}</Text>
    </View>
  );
}
