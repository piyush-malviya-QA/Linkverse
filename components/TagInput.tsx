import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

const CHIP_COLORS = [
  { bg: 'rgba(14,165,233,0.15)', fg: '#7DD3FC' },   // blue
  { bg: 'rgba(52,211,153,0.12)', fg: '#34D399' },    // green
  { bg: 'rgba(139,92,246,0.15)', fg: '#A78BFA' },    // purple
  { bg: 'rgba(245,158,11,0.15)', fg: '#FCD34D' },    // orange/amber
  { bg: 'rgba(236,72,153,0.15)', fg: '#F0ABFC' },    // pink
];

function tagColor(tag: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  return CHIP_COLORS[Math.abs(hash) % CHIP_COLORS.length];
}

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  allTags?: string[];
  placeholder?: string;
  onFocus?: () => void;
}

export function TagInput({ tags, onChange, allTags = [], placeholder, onFocus: onFocusProp }: TagInputProps) {
  const { t } = useTranslation();
  const T = useTheme();
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const tagSuggestions = useMemo(() => {
    const q = input.trim().toLowerCase();
    return allTags
      .filter(t => !tags.includes(t) && (q === '' || t.includes(q)))
      .slice(0, 6);
  }, [input, allTags, tags]);

  const showSuggestions = focused && (tagSuggestions.length > 0 || input.trim().length > 0);

  const addTag = (text: string) => {
    const trimmed = text.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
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

  const handleBlur = () => {
    setTimeout(() => {
      setFocused(false);
    }, 150);
  };

  const styles = useMemo(() => StyleSheet.create({
    wrapper: {
      position: 'relative',
      zIndex: 10,
    },
    container: {
      borderWidth: 1.5,
      borderColor: T.hairlineStrong,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 6,
      backgroundColor: T.screen,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 4,
      minHeight: 40,
    },
    containerFocused: {
      borderColor: T.violet,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 3,
      gap: 4,
    },
    chipMd: {
      paddingVertical: 3,
      paddingHorizontal: 8,
    },
    chipText: {
      fontSize: 11,
      fontWeight: '500',
      lineHeight: 14,
    },
    chipX: {
      fontSize: 14,
      fontWeight: '600',
      marginLeft: 2,
      lineHeight: 14,
    },
    textInput: {
      flex: 1,
      minWidth: 100,
      fontSize: 13,
      color: T.ink,
      paddingVertical: 4,
      paddingHorizontal: 2,
    },
    suggestionsBox: {
      marginTop: 6,
      padding: 6,
      backgroundColor: T.screen,
      borderWidth: 1,
      borderColor: T.hairline,
      borderRadius: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 4,
    },
    suggestionsHeader: {
      fontSize: 10,
      color: T.ink3,
      fontWeight: '500',
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      paddingHorizontal: 4,
      paddingBottom: 6,
    },
    suggestionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
    },
    createTagBtn: {
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: T.hairlineStrong,
      borderRadius: 3,
      paddingHorizontal: 8,
      paddingVertical: 3,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    createTagText: {
      fontSize: 12,
      color: T.ink2,
    },
  }), [T]);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.container, focused && styles.containerFocused]}>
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
        <TextInput
          ref={inputRef}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleSubmit}
          onKeyPress={handleKeyPress}
          onFocus={() => { setFocused(true); onFocusProp?.(); }}
          onBlur={handleBlur}
          placeholder={tags.length ? '' : (placeholder ?? t('components.tagInput.placeholder'))}
          placeholderTextColor={T.ink3}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.textInput}
          returnKeyType="done"
        />
      </View>

      {showSuggestions && (
        <View style={styles.suggestionsBox}>
          <Text style={styles.suggestionsHeader}>
            {input.trim() ? t('components.tagInput.matchingTags') : t('components.tagInput.recentTags')}
          </Text>
          <View style={styles.suggestionsRow}>
            {tagSuggestions.map(t => {
              const colors = tagColor(t);
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => addTag(t)}
                  activeOpacity={0.6}
                >
                  <View style={[styles.chip, styles.chipMd, { backgroundColor: colors.bg }]}>
                    <Text style={[styles.chipText, { color: colors.fg }]}>{t}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            {input.trim() && !allTags.includes(input.trim().toLowerCase()) && (
              <TouchableOpacity
                onPress={() => addTag(input)}
                activeOpacity={0.6}
              >
                <View style={styles.createTagBtn}>
                  <Ionicons name="add" size={10} color={T.ink2} />
                  <Text style={styles.createTagText}>
                    {t('components.tagInput.create', { tag: input.trim().toLowerCase() })}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
