import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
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
  const T = useTheme();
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
            width: 32, height: 32, borderRadius: 9,
            backgroundColor: iconBg ?? T.surface2,
            alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}
        >
          <Ionicons name={icon} size={17} color={iconColor ?? T.ink3} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: T.ink }}>{displayTitle}</Text>
        {description && <Text style={{ fontSize: 12, color: T.ink3, marginTop: 1 }}>{description}</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {right === 'chevron' && <Ionicons name="chevron-forward" size={16} color={T.ink3} />}
        {right === 'toggle' && handleToggle && (
          <IOSToggle value={toggleVal} onValueChange={handleToggle} />
        )}
        {typeof right !== 'string' && right}
        {type === 'picker' && onPickerPress && (
          <TouchableOpacity onPress={onPickerPress} activeOpacity={0.7}>
            <Text style={{ fontSize: 13, color: T.violetBright }}>{pickerLabel}</Text>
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
