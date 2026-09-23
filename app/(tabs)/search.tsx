import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { FlatList, ScrollView, Text, View, Linking, Share, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLinks, searchLinks, updateLink, deleteLink, getCollections, getDistinctTags, getDistinctDomains } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { MONO } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import LargeTitle from '../../components/LargeTitle';
import SearchPill from '../../components/SearchPill';
import { FilterBar } from '../../components/FilterBar';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';
import RecentSearches from '../../components/RecentSearches';
import SearchStartIllustration from '../../components/SearchStartIllustration';
import { useTranslation } from 'react-i18next';

const RECENT_SEARCHES_KEY = 'search_recent_queries';
const MAX_RECENT_SEARCHES = 8;

export default function SearchTabScreen() {
  const T = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filtered, setFiltered] = useState<Link[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([
      getCollections(),
      getDistinctTags(),
      getDistinctDomains(),
    ]).then(([cols, tagList, domainList]) => {
      setCollections(cols);
      setTags(tagList);
      setDomains(domainList);
    }).catch(() => {});

    AsyncStorage.getItem(RECENT_SEARCHES_KEY).then((raw) => {
      if (raw) setRecentSearches(JSON.parse(raw));
    }).catch(() => {});
  }, []);

  const addRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const next = [trimmed, ...prev.filter((t) => t.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
      AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  };

  // Text search now runs as a real FTS5 query (searchLinks()) instead of
  // filtering the entire library loaded into JS on every keystroke. The tag/
  // collection/domain chips are exact-match filters (not text search), so
  // they're still applied client-side over whichever result set searchLinks
  // /getLinks returned — small (search results) except in the filter-only,
  // no-query case, which still loads the full list; that residual cost is
  // plan §7.3's pagination work, not this fix's scope.
  useEffect(() => {
    const q = query.trim();
    const hasFilter = selectedTag !== null || selectedCollectionId !== null || selectedDomain !== null;

    if (!q && !hasFilter) {
      setFiltered([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      const fetchLinks = q ? searchLinks(q) : getLinks();
      fetchLinks.then((links) => {
        if (cancelled) return;
        const results = links.filter((link) => {
          if (selectedTag && !(link.tags || []).includes(selectedTag)) return false;
          if (selectedCollectionId !== null && link.collectionId !== selectedCollectionId) return false;
          if (selectedDomain && link.domain !== selectedDomain) return false;
          return true;
        });
        setFiltered(results);
      }).catch(() => {});
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedTag, selectedCollectionId, selectedDomain]);

  const handleTogglePin = async (id: string) => {
    try {
      const link = filtered.find(l => l.id === id);
      if (!link) return;
      const pinned = !link.pinned;
      await updateLink(id, { pinned });
      setFiltered(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
    } catch {
      Alert.alert(t('common.error'), t('errors.failedUpdate'));
    }
  };

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      setFiltered(prev => prev.filter(l => l.id !== id));
    } catch {
      Alert.alert(t('common.error'), t('errors.failedArchive'));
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
      t('library.deleteAlert.title'),
      t('library.deleteAlert.message'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLink(id);
              setFiltered(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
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
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }} edges={['top']}>
      <LargeTitle title={t('search.title')} />
      <Text style={{ fontSize: 15, color: T.ink2, paddingHorizontal: 16, marginBottom: 4 }}>
        {t('search.subtitle')}
      </Text>
      <View style={{ paddingTop: 8 }}>
        <SearchPill
          value={query}
          onChangeText={setQuery}
          onCancel={() => setQuery('')}
          onSubmitEditing={() => addRecentSearch(query)}
          placeholder={t('search.placeholder')}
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
        leftSlot={showResultsCount ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text style={{ fontFamily: MONO, fontSize: 11, color: T.violetBright, fontWeight: '700', letterSpacing: 0.5 }}>
              {filtered.length}
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 10, color: T.ink3, letterSpacing: 1.2, textTransform: 'uppercase' }}>
              {t('search.results', { count: filtered.length })}
            </Text>
          </View>
        ) : null}
      />

      {query.trim().length === 0 && !hasActiveFilter && (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 8 }}>
          <RecentSearches
            searches={recentSearches}
            onSelect={setQuery}
            onClearAll={clearRecentSearches}
          />
          <SearchStartIllustration />
        </ScrollView>
      )}

      {(query.trim().length > 0 || hasActiveFilter) && filtered.length === 0 && (
        <EmptyState
          emoji="😕"
          title={t('search.noResults')}
          subtitle={t('search.tryDifferent')}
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
          removeClippedSubviews={false}
        />
      )}
    </SafeAreaView>
  );
}
