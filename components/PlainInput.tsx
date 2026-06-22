import { useState } from 'react';
import { TextInput, TextInputProps } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface Props extends Omit<TextInputProps, 'style'> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export default function PlainInput({ value, onChangeText, placeholder, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const T = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={T.ink3}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: '100%',
        borderWidth: 1.5,
        borderColor: focused ? T.violet : T.hairlineStrong,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        color: T.ink,
        backgroundColor: T.surface,
        ...(focused && {
          shadowColor: T.violet,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.25,
          shadowRadius: 6,
        }),
      }}
      {...rest}
    />
  );
}
