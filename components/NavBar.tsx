import { View, Text } from 'react-native';
import { useTheme } from '../hooks/useTheme';
import NavIconButton from './NavIconButton';

interface Props {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  rightActions?: React.ReactNode;
}

export default function NavBar({ title, subtitle, onBack, rightActions }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        height: 50,
        borderBottomWidth: 1,
        borderBottomColor: T.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 10,
        backgroundColor: T.screen,
      }}
    >
      {onBack && <NavIconButton icon="chevron-back" onPress={onBack} color={T.violet} />}
      <View style={{ flex: 1 }}>
        {title && (
          <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: -0.02 * 17, color: T.ink }}>
            {title}
          </Text>
        )}
        {subtitle && <Text style={{ fontSize: 13, color: T.ink3, marginTop: 1 }}>{subtitle}</Text>}
      </View>
      {rightActions && <View style={{ marginLeft: 'auto', flexDirection: 'row', gap: 6, alignItems: 'center' }}>{rightActions}</View>}
    </View>
  );
}
