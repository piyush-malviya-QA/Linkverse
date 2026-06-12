import { useState } from 'react';
import { TextInput, TextInputProps } from 'react-native';
import { DARK } from '../constants/theme';

interface Props extends Omit<TextInputProps, 'style'> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export default function PlainInput({ value, onChangeText, placeholder, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={DARK.ink3}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: '100%',
        borderWidth: 1.5,
        borderColor: focused ? DARK.violet : DARK.hairlineStrong,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        color: DARK.ink,
        backgroundColor: DARK.surface,
        ...(focused && {
          shadowColor: DARK.violet,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.25,
          shadowRadius: 6,
        }),
      }}
      {...rest}
    />
  );
}
