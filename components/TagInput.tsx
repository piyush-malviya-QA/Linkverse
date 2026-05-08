import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { N } from '../constants/theme';

const CHIP_COLORS = [
  { bg: N.tagBlue, fg: N.tagBlueText },
  { bg: N.tagGreen, fg: N.tagGreenText },
  { bg: N.tagPurple, fg: N.tagPurpleText },
  { bg: N.tagOrange, fg: N.tagOrangeText },
  { bg: N.tagPink, fg: N.tagPinkText },
];

function tagColor(tag: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  return CHIP_COLORS[Math.abs(hash) % CHIP_COLORS.length];
}

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

export function TagInput({ tags, onChange, placeholder }: TagInputProps) {
  const [input, setInput] = useState('');
  const inputRef = useRef<TextInput>(null);

  const addTag = (text: string) => {
    const trimmed = text.trim().toLowerCase().replace(/,/g, '');
    if (!trimmed) return;
    if (tags.includes(trimmed)) {
      setInput('');
      return;
    }
    onChange([...tags, trimmed]);
    setInput('');
  };

  const removeTag = (index: number) => {
    onChange(tags.filter((_, i) => i !== index));
  };

  const handleSubmit = () => {
    if (input.trim()) addTag(input);
  };

  const handleKeyPress = (e: any) => {
    const key = e.nativeEvent.key;
    if (key === ',' || key === ' ') {
      if (input.trim()) addTag(input);
      return;
    }
    if (key === 'Backspace' && !input && tags.length > 0) {
      removeTag(tags.length - 1);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.chipRow}>
        {tags.map((tag, index) => {
          const colors = tagColor(tag);
          return (
            <TouchableOpacity
              key={`${tag}-${index}`}
              style={[styles.chip, { backgroundColor: colors.bg }]}
              onPress={() => removeTag(index)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chipText, { color: colors.fg }]}>{tag}</Text>
              <Text style={[styles.chipX, { color: colors.fg }]}>×</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={input}
        onChangeText={setInput}
        onSubmitEditing={handleSubmit}
        onKeyPress={handleKeyPress}
        placeholder={placeholder ?? 'Add tag…'}
        placeholderTextColor={N.inkFaint}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.textInput}
        returnKeyType="done"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: N.panel,
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    minHeight: 0,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  chipX: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 2,
  },
  textInput: {
    fontSize: 15,
    color: N.ink,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
});
