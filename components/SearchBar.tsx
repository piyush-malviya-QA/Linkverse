import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from 'react-i18next';

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

export function SearchBar({ onSearch, placeholder, debounceMs = 200 }: SearchBarProps) {
  const { t } = useTranslation();
  const T = useTheme();
  const [text, setText] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onSearch(text);
    }, debounceMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [text, debounceMs, onSearch]);

  const handleClear = () => {
    setText('');
    onSearch('');
  };

  const styles = useMemo(() => StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: T.surface,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginHorizontal: 12,
      marginVertical: 8,
      borderWidth: 1,
      borderColor: T.hairline,
    },
    icon: { marginRight: 8 },
    input: { flex: 1, fontSize: 15, color: T.ink, paddingVertical: 0 },
    clearBtn: { padding: 2, marginLeft: 4 },
  }), [T]);

  return (
    <View style={styles.container}>
      <Ionicons name="search" size={18} color={T.ink3} style={styles.icon} />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder ?? t('search.placeholder')}
        placeholderTextColor={T.ink3}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="never"
        returnKeyType="search"
      />
      {text.length > 0 && (
        <TouchableOpacity onPress={handleClear} activeOpacity={0.6} style={styles.clearBtn}>
          <Ionicons name="close-circle" size={18} color={T.ink3} />
        </TouchableOpacity>
      )}
    </View>
  );
}
