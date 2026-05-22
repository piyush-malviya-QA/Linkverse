import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { FlatList, Text, View, Linking, Share, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLinks, updateLink, deleteLink, getCollections, getDistinctTags, getDistinctDomains } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { N } from '../../constants/theme';
import LargeTitle from '../../components/LargeTitle';
import SearchPill from '../../components/SearchPill';
import { FilterBar } from '../../components/FilterBar';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';

export default function SearchTabScreen() {
  const [query, setQuery] = useState('');
  const [allLinks, setAllLinks] = useState<Link[]>([]);
  const [filtered, setFiltered] = useState<Link[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getLinks(),
      getCollections(),
      getDistinctTags(),
      getDistinctDomains(),
    ]).then(([links, cols, tagList, domainList]) => {
      setAllLinks(links);
      setCollections(cols);
      setTags(tagList);
      setDomains(domainList);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const q = query.toLowerCase().trim();
    const hasFilter = selectedTag !== null || selectedCollectionId !== null || selectedDomain !== null;

    if (!q && !hasFilter) {
      setFiltered([]);
      return;
    }

    const results = allLinks.filter((link) => {
      if (q) {
        const matchesText =
          (link.title || '').toLowerCase().includes(q) ||
          (link.url || '').toLowerCase().includes(q) ||
          (link.domain || '').toLowerCase().includes(q) ||
          (link.tags || []).some(t => t.toLowerCase().includes(q));
        if (!matchesText) return false;
      }
      if (selectedTag && !(link.tags || []).includes(selectedTag)) return false;
      if (selectedCollectionId !== null && link.collectionId !== selectedCollectionId) return false;
      if (selectedDomain && link.domain !== selectedDomain) return false;
      return true;
    });
    setFiltered(results);
  }, [query, allLinks, selectedTag, selectedCollectionId, selectedDomain]);

  const handleTogglePin = async (id: string) => {
    try {
      const link = allLinks.find(l => l.id === id);
      if (!link) return;
      const pinned = !link.pinned;
      await updateLink(id, { pinned });
      setAllLinks(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
      setFiltered(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
    } catch {
      Alert.alert('Error', 'Failed to update link');
    }
  };

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      setAllLinks(prev => prev.filter(l => l.id !== id));
      setFiltered(prev => prev.filter(l => l.id !== id));
    } catch {
      Alert.alert('Error', 'Failed to archive link');
    }
  };

  const handleShareLink = async (link: Link) => {
    try {
      await Share.share({ message: link.url });
    } catch {
      // silent
    }
  };

  const handleDeleteLink = async (id: string) => {
    Alert.alert(
      'Delete Link',
      'Are you sure you want to delete this link? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLink(id);
              setAllLinks(prev => prev.filter(l => l.id !== id));
              setFiltered(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert('Error', 'Failed to delete link');
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: Link }) => (
    <LinkRow
      link={item}
      onPress={() => router.push(`/links/${item.id}`)}
      onOpen={() => {
        if (item.url) {
          Linking.openURL(item.url).catch(() => {});
        }
      }}
      isPinned={item.pinned}
      onPin={() => handleTogglePin(item.id)}
      onArchive={() => handleArchiveLink(item.id)}
      onShare={() => handleShareLink(item)}
      onDelete={() => handleDeleteLink(item.id)}
    />
  );

  const keyExtractor = (item: Link) => item.id;

  const hasActiveFilter = selectedTag !== null || selectedCollectionId !== null || selectedDomain !== null;
  const showResultsCount = query.trim().length > 0 || hasActiveFilter;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <LargeTitle title="Search" />
      <View style={{ paddingTop: 8 }}>
        <SearchPill
          value={query}
          onChangeText={setQuery}
          onCancel={() => setQuery('')}
          placeholder="Search your links..."
        />
      </View>

      <FilterBar
        tags={tags}
        collections={collections}
        domains={domains}
        selectedTag={selectedTag}
        selectedCollectionId={selectedCollectionId}
        selectedDomain={selectedDomain}
        onTagChange={setSelectedTag}
        onCollectionChange={setSelectedCollectionId}
        onDomainChange={setSelectedDomain}
        onClearAll={() => {
          setSelectedTag(null);
          setSelectedCollectionId(null);
          setSelectedDomain(null);
        }}
      />

      {showResultsCount && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Text style={{ fontSize: 13, color: N.muted, fontWeight: '500' }}>
            {filtered.length} result{filtered.length === 1 ? '' : 's'}
          </Text>
        </View>
      )}

      {query.trim().length === 0 && !hasActiveFilter && (
        <EmptyState
          emoji="🔍"
          title="Search"
          subtitle="Start typing to search your links"
        />
      )}

      {(query.trim().length > 0 || hasActiveFilter) && filtered.length === 0 && (
        <EmptyState
          emoji="😕"
          title="No results"
          subtitle="Try a different search term"
        />
      )}

      {(query.trim().length > 0 || hasActiveFilter) && filtered.length > 0 && (
        <FlatList
          data={filtered}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 0 }}
        />
      )}
    </SafeAreaView>
  );
}
