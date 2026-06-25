import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

interface Action {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

interface Props {
  actions: Action[];
}

export default function ActionGrid({ actions }: Props) {
  const T = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
      {actions.map((action) => {
        const isDisabled = action.disabled ?? false;
        const isActive = action.active && !isDisabled;
        return (
          <TouchableOpacity
            key={action.label}
            onPress={action.onPress}
            activeOpacity={isDisabled ? 1 : 0.7}
            disabled={isDisabled}
            style={{
              width: '23%',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 6,
              paddingVertical: 12,
              borderWidth: 1,
              borderColor: isDisabled ? T.hairline : T.hairline,
              borderRadius: 12,
              backgroundColor: isDisabled ? T.surface2 : isActive ? 'rgba(124,58,237,0.15)' : T.surface,
              opacity: isDisabled ? 0.5 : 1,
            }}
          >
            <Ionicons
              name={action.icon}
              size={16}
              color={isDisabled ? T.ink3 : action.danger ? T.dead : isActive ? T.violetBright : T.ink2}
            />
            <Text
              style={{
                fontSize: 11.5,
                color: isDisabled ? T.ink3 : action.danger ? T.dead : isActive ? T.violetBright : T.ink2,
              }}
            >
              {action.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
