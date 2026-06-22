import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { FilterDropdown } from './FilterDropdown';
import type { Collection } from '../interfaces/interfaces';

interface FilterBarProps {
  tags: string[];
  collections: Collection[];
  domains: string[];
  selectedTag: string | null;
  selectedCollectionId: string | null;
  selectedDomain: string | null;
  onTagChange: (tag: string | null) => void;
  onCollectionChange: (id: string | null) => void;
  onDomainChange: (domain: string | null) => void;
  onClearAll: () => void;
}

export function FilterBar({
  tags, collections, domains,
  selectedTag, selectedCollectionId, selectedDomain,
  onTagChange, onCollectionChange, onDomainChange,
  onClearAll,
}: FilterBarProps) {
  const { t } = useTranslation();
  const T = useTheme();
  const hasActiveFilter = selectedTag !== null || selectedCollectionId !== null || selectedDomain !== null;

  const tagOptions = useMemo(() => tags.map(t => ({ id: t, label: t })), [tags]);
  const collectionOptions = useMemo(() =>
    collections.map(c => ({ id: c.id, label: c.name })),
    [collections]
  );
  const domainOptions = useMemo(() => domains.map(d => ({ id: d, label: d })), [domains]);

  const styles = useMemo(() => StyleSheet.create({
    container: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 12, paddingVertical: 6, gap: 8,
    },
    scrollContent: { gap: 8, paddingRight: 8, flex: 1 },
    clearAllBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 4,
      paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4,
      backgroundColor: 'rgba(248,113,122,0.12)',
    },
    clearAllText: { fontSize: 12, color: T.dead, fontWeight: '600' },
  }), [T]);

  if (tags.length === 0 && collections.length === 0 && domains.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <FilterDropdown
          label={t('components.filterBar.tag')} icon="pricetag-outline"
          options={tagOptions} selectedId={selectedTag} onSelect={onTagChange}
        />
        <FilterDropdown
          label={t('components.filterBar.collection')} icon="folder-outline"
          options={collectionOptions} selectedId={selectedCollectionId} onSelect={onCollectionChange}
        />
        <FilterDropdown
          label={t('components.filterBar.domain')} icon="globe-outline"
          options={domainOptions} selectedId={selectedDomain} onSelect={onDomainChange}
        />
      </ScrollView>

      {hasActiveFilter && (
        <TouchableOpacity onPress={onClearAll} activeOpacity={0.6} style={styles.clearAllBtn}>
          <Ionicons name="close-circle-outline" size={16} color={T.dead} />
          <Text style={styles.clearAllText}>{t('components.filterBar.clear')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

