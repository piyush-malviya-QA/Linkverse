import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

export interface SettingsRowProps {
  label: string;
  description?: string;
  value: boolean;
  onToggle: () => void;
  type?: 'toggle' | 'picker';
  pickerLabel?: string;
  pickerIcon?: keyof typeof Ionicons.glyphMap;
  onPickerPress?: () => void;
}

export function SettingsRow({
  label,
  description,
  value,
  onToggle,
  type = 'toggle',
  pickerLabel,
  pickerIcon = 'ellipsis-horizontal',
  onPickerPress,
}: SettingsRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.labelCol}>
        <Text style={styles.label}>{label}</Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>
      {type === 'toggle' ? (
        <Switch
          value={value}
          onValueChange={onToggle}
          trackColor={{ false: N.rule, true: N.accent }}
          thumbColor={value ? '#ffffff' : '#f4f3f4'}
        />
      ) : (
        <TouchableOpacity style={styles.picker} onPress={onPickerPress} activeOpacity={0.7}>
          <Ionicons name={pickerIcon} size={16} color={N.inkMuted} />
          <Text style={styles.pickerLabel}>{pickerLabel}</Text>
          <Ionicons name="chevron-forward" size={16} color={N.inkFaint} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  labelCol: {
    flex: 1,
    marginRight: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: N.ink,
  },
  description: {
    fontSize: 13,
    color: N.inkMuted,
    marginTop: 3,
    lineHeight: 18,
  },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: N.bg,
  },
  pickerLabel: {
    fontSize: 14,
    color: N.inkMuted,
  },
});
