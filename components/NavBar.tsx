import { View, Text } from 'react-native';
import { DARK } from '../constants/theme';
import NavIconButton from './NavIconButton';

interface Props {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  rightActions?: React.ReactNode;
}

export default function NavBar({ title, subtitle, onBack, rightActions }: Props) {
  return (
    <View
      style={{
        height: 50,
        borderBottomWidth: 1,
        borderBottomColor: DARK.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 10,
        backgroundColor: DARK.screen,
      }}
    >
      {onBack && <NavIconButton icon="chevron-back" onPress={onBack} color={DARK.violet} />}
      <View style={{ flex: 1 }}>
        {title && (
          <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: -0.02 * 17, color: DARK.ink }}>
            {title}
          </Text>
        )}
        {subtitle && <Text style={{ fontSize: 13, color: DARK.ink3, marginTop: 1 }}>{subtitle}</Text>}
      </View>
      {rightActions && <View style={{ marginLeft: 'auto', flexDirection: 'row', gap: 6, alignItems: 'center' }}>{rightActions}</View>}
    </View>
  );
}
