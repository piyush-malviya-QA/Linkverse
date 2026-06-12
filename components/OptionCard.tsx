import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK } from '../constants/theme';

interface Props {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}

export default function OptionCard({ title, description, checked, onToggle, children }: Props) {
  return (
    <TouchableOpacity
      onPress={onToggle}
      activeOpacity={0.7}
      style={{
        borderWidth: 1.5,
        borderColor: checked ? DARK.violet : DARK.hairline,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        backgroundColor: checked ? 'rgba(124,58,237,0.12)' : DARK.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 5,
            borderWidth: 1.5,
            borderColor: checked ? DARK.violet : DARK.hairlineStrong,
            backgroundColor: checked ? DARK.violet : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 1,
            flexShrink: 0,
          }}
        >
          {checked && <Ionicons name="checkmark" size={12} color="#fff" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: DARK.ink, marginBottom: 3 }}>
            {title}
          </Text>
          <Text style={{ fontSize: 12, color: checked ? DARK.violetBright : DARK.ink2, lineHeight: 12 * 1.45 }}>
            {description}
          </Text>
        </View>
      </View>
      {checked && children && (
        <View
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: DARK.hairline,
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {children}
        </View>
      )}
    </TouchableOpacity>
  );
}
