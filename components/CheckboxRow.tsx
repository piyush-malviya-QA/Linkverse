import React, { useMemo } from 'react';
import { StyleSheet, Text, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { Tooltip } from './Tooltip';

interface CheckboxRowProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  hint?: string;
  tooltip?: string;
}

export function CheckboxRow({ checked, onToggle, label, hint, tooltip }: CheckboxRowProps) {
  const T = useTheme();

  const styles = useMemo(() => StyleSheet.create({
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
      borderColor: T.ink3,
      backgroundColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    checkboxChecked: {
      borderColor: T.violet,
      backgroundColor: T.violet,
    },
    textCol: { flex: 1 },
    label: {
      fontSize: 14,
      fontWeight: '500',
      color: T.ink,
      marginBottom: 2,
    },
    labelChecked: {
      fontWeight: '600',
    },
    hint: {
      fontSize: 12,
      color: T.ink3,
      lineHeight: 17,
    },
  }), [T]);

  const content = (
    <Pressable
      style={styles.row}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
      </View>
      <View style={styles.textCol}>
        <Text style={[styles.label, checked && styles.labelChecked]}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </Pressable>
  );

  if (tooltip) {
    return <Tooltip content={tooltip}>{content}</Tooltip>;
  }

  return content;
}
