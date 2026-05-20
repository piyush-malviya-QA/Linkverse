import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinkCard } from '../components/LinkCard';
import { SearchBar } from '../components/SearchBar';
import { FilterBar } from '../components/FilterBar';
import { Link as LinkType, Collection } from '../interfaces/interfaces';
import LargeTitle from '../components/LargeTitle';
import { N } from '../constants/theme';
import { getLinks, getDistinctTags, getCollections, getDistinctDomains } from '../utils/db';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [links, setLinks] = useState<LinkType[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [allCollections, setAllCollections] = useState<Collection[]>([]);
  const [allDomains, setAllDomains] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null | undefined>(undefined);
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [linksData, tags, collections, domains] = await Promise.all([
        getLinks(),
        getDistinctTags(),
        getCollections(),
        getDistinctDomains(),
      ]);
      setLinks(linksData);
      setAllTags(tags);
      setAllCollections(collections);
      setAllDomains(domains);
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const filteredLinks = useMemo(() => {
    const hasQuery = searchQuery.trim().length > 0;
    const hasTag = selectedTag !== null;
    const hasCollection = selectedCollectionId !== undefined;
    const hasDomain = selectedDomain !== null;

    if (!hasQuery && !hasTag && !hasCollection && !hasDomain) return [];

    let result = links;

    if (hasQuery) {
      result = result.filter(l => l.title.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    if (hasTag) {
      result = result.filter(l => l.tags?.includes(selectedTag!));
    }

    if (hasCollection) {
      if (selectedCollectionId === null) {
        result = result.filter(l => !l.collectionId);
      } else {
        result = result.filter(l => l.collectionId === selectedCollectionId);
      }
    }

    if (hasDomain) {
      result = result.filter(l => l.domain.toLowerCase().includes(selectedDomain!.toLowerCase()));
    }

    return result;
  }, [links, searchQuery, selectedTag, selectedCollectionId, selectedDomain]);

  const handleClearAll = () => {
    setSelectedTag(null);
    setSelectedCollectionId(undefined);
    setSelectedDomain(null);
  };

  const hasActiveFilter = searchQuery.trim().length > 0 || selectedTag !== null || selectedCollectionId !== undefined || selectedDomain !== null;

  const renderItem = ({ item }: { item: LinkType }) => (
    <LinkCard link={item} onOpen={id => router.push(`/links/${id}`)} />
  );

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
              <LargeTitle
                title="Search"
              />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={N.ink} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Search</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={N.accent} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
                    <LargeTitle
                title="Search"
              />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={N.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Search</Text>
        <View style={{ width: 22 }} />
      </View>

      <SearchBar onSearch={setSearchQuery} />

      <FilterBar
        tags={allTags}
        collections={allCollections}
        domains={allDomains}
        selectedTag={selectedTag}
        selectedCollectionId={selectedCollectionId}
        selectedDomain={selectedDomain}
        onTagChange={setSelectedTag}
        onCollectionChange={setSelectedCollectionId}
        onDomainChange={setSelectedDomain}
        onClearAll={handleClearAll}
      />

      {hasActiveFilter ? (
        <FlatList
          data={filteredLinks}
          renderItem={renderItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyEmoji}>🔍</Text>
              <Text style={styles.emptyTitle}>No results</Text>
              <Text style={styles.emptySubtitle}>Try a different search or clear filters</Text>
            </View>
          }
        />
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>🔍</Text>
          <Text style={styles.emptyTitle}>Search your links</Text>
          <Text style={styles.emptySubtitle}>Type to search by title, or use filters below</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: N.rule,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '600', color: N.ink },
  listContent: { paddingHorizontal: 12, paddingTop: 8 },
  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyState: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 60 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: N.ink, marginBottom: 6 },
  emptySubtitle: { fontSize: 15, color: N.inkMuted, textAlign: 'center' },
});
