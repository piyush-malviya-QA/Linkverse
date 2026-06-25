import { Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { letterGradient } from '../constants/theme';

interface Props {
  domain: string;
  size?: number;
}

export default function LetterFavicon({ domain, size = 42 }: Props) {
  const letter = domain?.charAt(0).toUpperCase() || '?';
  const [start, end] = letterGradient(domain || '');
  const borderRadius = Math.round(size * 0.31);
  const fontSize = Math.round(size * 0.405);

  return (
    <LinearGradient
      colors={[start, end]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: start,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 4,
        elevation: 4,
      }}
    >
      <Text
        style={{
          fontSize,
          fontWeight: '700',
          color: '#fff',
          includeFontPadding: false,
        }}
      >
        {letter}
      </Text>
    </LinearGradient>
  );
}
