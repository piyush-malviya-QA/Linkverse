import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { Tooltip } from './Tooltip';

interface CheckboxRowProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  hint?: string;
  tooltip?: string;
}

export function CheckboxRow({ checked, onToggle, label, hint, tooltip }: CheckboxRowProps) {
  const content = (
    <TouchableOpacity
      style={styles.row}
      onPress={onToggle}
      activeOpacity={0.7}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Ionicons name="checkmark" size={14} color={N.bg} />}
      </View>
      <View style={styles.textCol}>
        <Text style={[styles.label, checked && styles.labelChecked]}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </TouchableOpacity>
  );

  if (tooltip) {
    return <Tooltip content={tooltip}>{content}</Tooltip>;
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: N.inkFaint,
    backgroundColor: N.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxChecked: {
    borderColor: N.accent,
    backgroundColor: N.accent,
  },
  textCol: { flex: 1 },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: N.ink,
    marginBottom: 2,
  },
  labelChecked: {
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    color: N.inkFaint,
    lineHeight: 17,
  },
});
