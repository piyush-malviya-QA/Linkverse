import { useState } from 'react';
import { TextInput, TextInputProps } from 'react-native';
import { N } from '../constants/theme';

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
      placeholderTextColor={N.faint}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: '100%',
        borderWidth: 1.5,
        borderColor: focused ? N.accent : N.line2,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        color: N.text,
        backgroundColor: N.canvas,
        ...(focused && {
          shadowColor: N.accent,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.15,
          shadowRadius: 6,
        }),
      }}
      {...rest}
    />
  );
}
