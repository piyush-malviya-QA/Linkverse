import React, { useState, useEffect, useRef } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { useTranslation } from 'react-i18next';

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

export function SearchBar({ onSearch, placeholder, debounceMs = 200 }: SearchBarProps) {
  const { t } = useTranslation();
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

  return (
    <View style={styles.container}>
      <Ionicons name="search" size={18} color={N.inkFaint} style={styles.icon} />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder ?? t('search.placeholder')}
        placeholderTextColor={N.inkFaint}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="never"
        returnKeyType="search"
      />
      {text.length > 0 && (
        <TouchableOpacity onPress={handleClear} activeOpacity={0.6} style={styles.clearBtn}>
          <Ionicons name="close-circle" size={18} color={N.inkFaint} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: N.panel,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: N.rule,
  },
  icon: { marginRight: 8 },
  input: { flex: 1, fontSize: 15, color: N.ink, paddingVertical: 0 },
  clearBtn: { padding: 2, marginLeft: 4 },
});
