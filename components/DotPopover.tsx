import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK } from '../constants/theme';

export interface DotPopoverAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}

interface Props {
  visible: boolean;
  actions: DotPopoverAction[];
}

export default function DotPopover({ visible, actions }: Props) {
  if (!visible) return null;

  return (
    <View
      style={{
        position: 'absolute',
        right: 36,
        top: 36,
        minWidth: 160,
        backgroundColor: DARK.surface,
        borderWidth: 1,
        borderColor: DARK.hairline,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.14,
        shadowRadius: 32,
        elevation: 8,
        overflow: 'hidden',
        zIndex: 100,
      }}
    >
      {actions.map((action, index) => (
        <TouchableOpacity
          key={action.label}
          onPress={action.onPress}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderBottomWidth: index < actions.length - 1 ? 1 : 0,
            borderBottomColor: DARK.hairline,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: action.danger ? 'rgba(248,113,122,0.15)' : DARK.surface2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={action.icon}
              size={17}
              color={action.danger ? DARK.dead : DARK.ink2}
            />
          </View>
          <Text
            style={{
              fontSize: 14,
              color: action.danger ? DARK.dead : DARK.ink,
            }}
          >
            {action.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
