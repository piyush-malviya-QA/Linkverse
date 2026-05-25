import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

interface Action {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
}

interface Props {
  actions: Action[];
}

export default function ActionGrid({ actions }: Props) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
      {actions.map((action) => (
        <TouchableOpacity
          key={action.label}
          onPress={action.onPress}
          activeOpacity={0.7}
          style={{
            width: '23%',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 6,
            paddingVertical: 12,
            borderWidth: 1,
            borderColor: N.line2,
            borderRadius: 12,
            backgroundColor: action.active ? N.accentSoft : N.canvas,
          }}
        >
          <Ionicons
            name={action.icon}
            size={16}
            color={action.danger ? N.red : action.active ? N.accentText : N.text2}
          />
          <Text
            style={{
              fontSize: 11.5,
              color: action.danger ? N.red : action.active ? N.accentText : N.text2,
            }}
          >
            {action.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
