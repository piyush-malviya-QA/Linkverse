import React, { useState, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, Modal, Pressable,
  TextInput, StyleSheet, FlatList,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface FilterOption {
  id: string;
  label: string;
  subtitle?: string;
}

interface FilterDropdownProps {
  label: string;
  icon: string;
  options: FilterOption[];
  selectedId: string | null | undefined;
  onSelect: (id: string | null) => void;
}

export function FilterDropdown({ label, icon, options, selectedId, onSelect }: FilterDropdownProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const insets = useSafeAreaInsets();

  const filtered = useMemo(() => {
    if (!searchText.trim()) return options;
    const q = searchText.toLowerCase();
    return options.filter(o => o.label.toLowerCase().includes(q) || (o.subtitle && o.subtitle.toLowerCase().includes(q)));
  }, [options, searchText]);

  const selected = options.find(o => o.id === selectedId);

  const handleSelect = (id: string | null) => {
    onSelect(id);
    setVisible(false);
    setSearchText('');
  };

  return (
    <>
      <TouchableOpacity
        style={[styles.trigger, selected && styles.triggerSelected]}
        onPress={() => setVisible(true)}
        activeOpacity={0.7}
      >
        <Ionicons name={icon as any} size={14} color={selected ? N.accent : N.inkMuted} />
        <Text style={[styles.triggerText, selected && styles.triggerTextSelected]} numberOfLines={1}>
          {selected ? selected.label : label}
        </Text>
        {selected && (
          <TouchableOpacity onPress={() => handleSelect(null)} hitSlop={4}>
            <Ionicons name="close" size={14} color={N.inkMuted} />
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => { setVisible(false); setSearchText(''); }}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => { setVisible(false); setSearchText(''); }} />
          <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom) }]}>
            <View style={styles.handle} />
            <Text style={styles.title}>{label}</Text>

            <View style={styles.searchContainer}>
              <Ionicons name="search" size={16} color={N.inkFaint} />
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                placeholder={t('components.filterDropdown.search')}
                placeholderTextColor={N.inkFaint}
                style={styles.searchInput}
                autoCapitalize="none"
                autoFocus
              />
              {searchText.length > 0 && (
                <TouchableOpacity onPress={() => setSearchText('')}>
                  <Ionicons name="close-circle" size={16} color={N.inkFaint} />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[styles.option, selectedId === null && styles.optionSelected]}
              onPress={() => handleSelect(null)}
            >
              <Text style={[styles.optionText, selectedId === null && styles.optionTextSelected]}>{t('components.filterDropdown.all')}</Text>
              {selectedId === null && <Ionicons name="checkmark" size={16} color={N.accent} />}
            </TouchableOpacity>

            <FlatList
              data={filtered}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.option, selectedId === item.id && styles.optionSelected]}
                  onPress={() => handleSelect(item.id)}
                >
                  <View style={styles.optionContent}>
                    <Text style={styles.optionText} numberOfLines={1}>{item.label}</Text>
                    {item.subtitle && <Text style={styles.optionSubtitle} numberOfLines={1}>{item.subtitle}</Text>}
                  </View>
                  {selectedId === item.id && <Ionicons name="checkmark" size={16} color={N.accent} />}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.empty}><Text style={styles.emptyText}>{t('components.filterDropdown.noResults')}</Text></View>
              }
              style={styles.list}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6,
    borderWidth: 1, borderColor: N.rule, backgroundColor: N.panel, maxWidth: 140,
  },
  triggerSelected: { borderColor: N.accent, backgroundColor: N.accentSoft },
  triggerText: { fontSize: 13, color: N.inkMuted, flex: 1 },
  triggerTextSelected: { color: N.accent, fontWeight: '500' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    backgroundColor: N.bg, borderTopLeftRadius: 12, borderTopRightRadius: 12,
    paddingHorizontal: 16, maxHeight: '60%',
  },
  handle: {
    width: 36, height: 4, backgroundColor: N.ruleStrong,
    borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 12,
  },
  title: { fontSize: 16, fontWeight: '600', color: N.ink, marginBottom: 12 },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: N.panel, borderRadius: 6, paddingHorizontal: 10,
    paddingVertical: 8, marginBottom: 12, borderWidth: 1, borderColor: N.rule,
  },
  searchInput: { flex: 1, fontSize: 14, color: N.ink, paddingVertical: 0 },
  list: { maxHeight: 300 },
  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, paddingHorizontal: 8, borderRadius: 6,
  },
  optionSelected: { backgroundColor: N.hover },
  optionContent: { flex: 1 },
  optionText: { fontSize: 14, color: N.ink },
  optionTextSelected: { fontWeight: '600', color: N.accent },
  optionSubtitle: { fontSize: 12, color: N.inkFaint, marginTop: 2 },
  empty: { paddingVertical: 32, alignItems: 'center' },
  emptyText: { fontSize: 14, color: N.inkMuted },
});
