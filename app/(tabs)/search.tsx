import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { FlatList, Text, View, Linking, Share, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLinks, updateLink, deleteLink } from '../../utils/db';
import { Link } from '../../interfaces/interfaces';
import { N } from '../../constants/theme';
import SearchPill from '../../components/SearchPill';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';

export default function SearchTabScreen() {
  const [query, setQuery] = useState('');
  const [allLinks, setAllLinks] = useState<Link[]>([]);
  const [filtered, setFiltered] = useState<Link[]>([]);

  useEffect(() => {
    getLinks().then(setAllLinks).catch(() => setAllLinks([]));
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setFiltered([]);
      return;
    }
    const q = query.toLowerCase();
    const results = allLinks.filter((link) => {
      const inTitle = (link.title || '').toLowerCase().includes(q);
      const inUrl = (link.url || '').toLowerCase().includes(q);
      const inDomain = (link.domain || '').toLowerCase().includes(q);
      const inTags = (link.tags || []).some((tag) => tag.toLowerCase().includes(q));
      return inTitle || inUrl || inDomain || inTags;
    });
    setFiltered(results);
  }, [query, allLinks]);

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

  const showResultsCount = query.trim().length > 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <View style={{ paddingTop: 8 }}>
        <SearchPill
          value={query}
          onChangeText={setQuery}
          onCancel={() => setQuery('')}
          placeholder="Search your links..."
        />
      </View>

      {showResultsCount && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Text style={{ fontSize: 13, color: N.muted, fontWeight: '500' }}>
            {filtered.length} result{filtered.length === 1 ? '' : 's'}
          </Text>
        </View>
      )}

      {query.trim().length === 0 && (
        <EmptyState
          emoji="🔍"
          title="Search"
          subtitle="Start typing to search your links"
        />
      )}

      {query.trim().length > 0 && filtered.length === 0 && (
        <EmptyState
          emoji="😕"
          title="No results"
          subtitle="Try a different search term"
        />
      )}

      {query.trim().length > 0 && filtered.length > 0 && (
        <FlatList
          data={filtered}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        />
      )}
    </SafeAreaView>
  );
}
