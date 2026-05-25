import { View, Text } from 'react-native';
import { letterColor } from '../constants/theme';

interface Props {
  domain: string;
}

export default function LetterFavicon({ domain }: Props) {
  const letter = domain?.charAt(0).toUpperCase() || '?';
  const colors = letterColor(domain || '');
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.fg }}>{letter}</Text>
    </View>
  );
}
