import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { FilterDropdown } from './FilterDropdown';
import type { Collection } from '../interfaces/interfaces';

interface FilterBarProps {
  tags: string[];
  collections: Collection[];
  domains: string[];
  selectedTag: string | null;
  selectedCollectionId: string | null | undefined;
  selectedDomain: string | null;
  onTagChange: (tag: string | null) => void;
  onCollectionChange: (id: string | null | undefined) => void;
  onDomainChange: (domain: string | null) => void;
  onClearAll: () => void;
}

export function FilterBar({
  tags, collections, domains,
  selectedTag, selectedCollectionId, selectedDomain,
  onTagChange, onCollectionChange, onDomainChange,
  onClearAll,
}: FilterBarProps) {
  const hasActiveFilter = selectedTag !== null || selectedCollectionId !== undefined || selectedDomain !== null;

  const tagOptions = useMemo(() => tags.map(t => ({ id: t, label: t })), [tags]);
  const collectionOptions = useMemo(() =>
    collections.map(c => ({ id: c.id, label: c.name })),
    [collections]
  );
  const domainOptions = useMemo(() => domains.map(d => ({ id: d, label: d })), [domains]);

  if (tags.length === 0 && collections.length === 0 && domains.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <FilterDropdown
          label="Tag" icon="pricetag-outline"
          options={tagOptions} selectedId={selectedTag} onSelect={onTagChange}
        />
        <FilterDropdown
          label="Collection" icon="folder-outline"
          options={collectionOptions} selectedId={selectedCollectionId} onSelect={onCollectionChange}
        />
        <FilterDropdown
          label="Domain" icon="globe-outline"
          options={domainOptions} selectedId={selectedDomain} onSelect={onDomainChange}
        />
      </ScrollView>

      {hasActiveFilter && (
        <TouchableOpacity onPress={onClearAll} activeOpacity={0.6} style={styles.clearAllBtn}>
          <Ionicons name="close-circle-outline" size={16} color={N.accent} />
          <Text style={styles.clearAllText}>Clear</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 6, gap: 8,
  },
  scrollContent: { gap: 8, paddingRight: 8, flex: 1 },
  clearAllBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4,
    backgroundColor: N.accentSoft,
  },
  clearAllText: { fontSize: 12, color: N.accent, fontWeight: '600' },
});
