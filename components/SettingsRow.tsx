import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import IOSToggle from './IOSToggle';

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  title?: string;
  label?: string;
  description?: string;
  right?: 'chevron' | 'toggle' | React.ReactNode;
  onPress?: () => void;
  toggleValue?: boolean;
  value?: boolean;
  onToggleChange?: (v: boolean) => void;
  onToggle?: (v: boolean) => void;
  type?: string;
  pickerLabel?: string;
  onPickerPress?: () => void;
}

export function SettingsRow({
  icon,
  iconBg,
  iconColor,
  title,
  label,
  description,
  right,
  onPress,
  toggleValue,
  value,
  onToggleChange,
  onToggle,
  type,
  pickerLabel,
  onPickerPress,
}: Props) {
  const displayTitle = title ?? label ?? '';
  const toggleVal = toggleValue ?? value ?? false;
  const handleToggle = onToggleChange ?? onToggle;

  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        minHeight: 54,
      }}
    >
      {icon && (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            backgroundColor: iconBg ?? N.panel2,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Ionicons name={icon} size={16} color={iconColor ?? N.muted} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: N.text }}>{displayTitle}</Text>
        {description && <Text style={{ fontSize: 12, color: N.muted, marginTop: 1 }}>{description}</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {right === 'chevron' && <Ionicons name="chevron-forward" size={16} color={N.faint} />}
        {right === 'toggle' && handleToggle && (
          <IOSToggle value={toggleVal} onValueChange={handleToggle} />
        )}
        {typeof right !== 'string' && right}
        {type === 'picker' && onPickerPress && (
          <TouchableOpacity onPress={onPickerPress} activeOpacity={0.7}>
            <Text style={{ fontSize: 13, color: N.accent }}>{pickerLabel}</Text>
          </TouchableOpacity>
        )}
        {type !== 'picker' && handleToggle && right !== 'toggle' && right !== 'chevron' && !right && (
          <IOSToggle value={toggleVal} onValueChange={handleToggle} />
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

export default SettingsRow;
