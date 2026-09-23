import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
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
  leftSlot?: React.ReactNode;
}

export function FilterBar({
  tags, collections, domains,
  selectedTag, selectedCollectionId, selectedDomain,
  onTagChange, onCollectionChange, onDomainChange,
  onClearAll, leftSlot,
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
    container: { paddingHorizontal: 16, paddingVertical: 2, gap: 8 },
    row: { flexDirection: 'row', gap: 8 },
    pill: { flex: 1 },
    footerRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      marginTop: 2,
    },
    clearAllBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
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
      <View style={styles.row}>
        <View style={styles.pill}>
          <FilterDropdown
            label={t('components.filterBar.tag')}
            options={tagOptions} selectedId={selectedTag} onSelect={onTagChange}
          />
        </View>
        <View style={styles.pill}>
          <FilterDropdown
            label={t('components.filterBar.collection')}
            options={collectionOptions} selectedId={selectedCollectionId} onSelect={onCollectionChange}
          />
        </View>
        <View style={styles.pill}>
          <FilterDropdown
            label={t('components.filterBar.domain')}
            options={domainOptions} selectedId={selectedDomain} onSelect={onDomainChange}
          />
        </View>
      </View>

      {(leftSlot || hasActiveFilter) && (
        <View style={styles.footerRow}>
          {leftSlot ?? <View />}
          {hasActiveFilter && (
            <TouchableOpacity onPress={onClearAll} activeOpacity={0.6} style={styles.clearAllBtn}>
              <Ionicons name="close-circle-outline" size={16} color={T.dead} />
              <Text style={styles.clearAllText}>{t('components.filterBar.clear')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

