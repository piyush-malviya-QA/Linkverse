import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';

type ButtonVariant = 'primary' | 'secondary' | 'tertiary';

interface ButtonProps {
  label: string;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

const VARIANT_STYLES: Record<ButtonVariant, { activeBg: string; activeText: string; border: string; disabledBg: string; disabledText: string; disabledBorder: string }> = {
  primary: {
    activeBg: '#8B5CF6',
    activeText: '#fff',
    border: '#8B5CF6',
    disabledBg: '#1C1729',
    disabledText: '#615A7C',
    disabledBorder: '#1C1729',
  },
  secondary: {
    activeBg: '#1C1729',
    activeText: '#A78BFA',
    border: 'rgba(255,255,255,0.12)',
    disabledBg: '#15121F',
    disabledText: '#615A7C',
    disabledBorder: 'rgba(255,255,255,0.07)',
  },
  tertiary: {
    activeBg: 'transparent',
    activeText: '#A78BFA',
    border: 'transparent',
    disabledBg: 'transparent',
    disabledText: '#615A7C',
    disabledBorder: 'transparent',
  },
};

export function Button({ label, variant = 'primary', disabled = false, loading = false, onPress, style }: ButtonProps) {
  const colors = VARIANT_STYLES[variant];
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        !isDisabled && { backgroundColor: colors.activeBg, borderColor: colors.activeBg },
        isDisabled && { backgroundColor: colors.disabledBg, borderColor: colors.disabledBorder },
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.activeText} />
      ) : (
        <Text
          style={[
            styles.label,
            !isDisabled && { color: colors.activeText },
            disabled && { color: colors.disabledText },
          ]}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 80,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
