import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { getLinks, updateLink } from '../../utils/db';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinkCard, getSavedDay, getSavedAtLabel } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces';
import { checkLinkStatus } from '../../utils/linkChecker';
import { N } from '../../constants/theme';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function repingStaleLinks(links: LinkType[]): Promise<void> {
  const now = Date.now();
  const stale = links.filter(link => {
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now - lastChecked > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return;

  await Promise.all(
    stale.map(async link => {
      const { status } = await checkLinkStatus(link.url);
      const lastCheckedAt = new Date().toISOString();
      const changes: Partial<LinkType> = { lastCheckedAt };
      if ((link.status ?? 'unknown') !== status) changes.status = status;
      await updateLink(link.id, changes);
    })
  );
}

type TabId = 'all' | 'today' | 'pinned' | 'archive';

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'archive', label: 'Archive' },
];

const DAY_GROUPS = [
  { id: 'today' as const, label: 'Today' },
  { id: 'yesterday' as const, label: 'Yesterday' },
  { id: 'week' as const, label: 'This week' },
  { id: 'older' as const, label: 'Earlier' },
];

function EmptyState({ tab }: { tab: TabId }) {
  const messages: Record<TabId, string> = {
    all: 'Tap + to save your first link.',
    today: 'No links saved today.',
    pinned: 'Pin a link to keep it close.',
    archive: 'Archived links will appear here.',
  };
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyEmoji}>🌱</Text>
      <Text style={styles.emptyTitle}>Nothing here</Text>
      <Text style={styles.emptySubtitle}>{messages[tab]}</Text>
    </View>
  );
}

export default function Index() {
  const [activeTab, setActiveTab] = useState<TabId>('all');
  const [links, setLinks] = useState<LinkType[]>([]);
  const swipeStartX = useRef<number | null>(null);
  const isFocused = useIsFocused();

  const fetchLinks = async () => {
    try {
      const data = await getLinks();
      setLinks(data);
    } catch {
      setLinks([]);
    }
  };

  const handleTogglePin = async (id: string) => {
    try {
      const link = links.find(l => l.id === id);
      if (!link) return;
      const pinned = !link.pinned;
      await updateLink(id, { pinned });
      setLinks(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
    } catch {
      Alert.alert('Error', 'Failed to update link');
    }
  };

  useEffect(() => {
    if (isFocused) {
      fetchLinks();
      getLinks()
        .then(loaded => repingStaleLinks(loaded))
        .then(() => fetchLinks())
        .catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  const getVisible = (): LinkType[] => {
    switch (activeTab) {
      case 'today':
        return links.filter(l => l.state !== 'archived' && getSavedDay(l.createdAt) === 'today');
      case 'pinned':
        return links.filter(l => l.pinned);
      case 'archive':
        return links.filter(l => l.state === 'archived');
      default:
        return links.filter(l => l.state !== 'archived');
    }
  };

  const visible = getVisible();

  const groups = DAY_GROUPS.map(g => ({
    label: g.label,
    dayId: g.id,
    items: visible.filter(l => getSavedDay(l.createdAt) === g.id),
  })).filter(g => g.items.length > 0);

  // Build flat list items for FlatList
  type ListItem =
    | { type: 'header'; label: string; count: number }
    | { type: 'link'; link: LinkType };

  const listItems: ListItem[] = [];
  for (const group of groups) {
    listItems.push({ type: 'header', label: group.label, count: group.items.length });
    for (const link of group.items) {
      listItems.push({ type: 'link', link });
    }
  }

  const nonArchived = links.filter(l => l.state !== 'archived');
  const lastSaved = links[0]
    ? getSavedAtLabel(links[0].createdAt).toLowerCase()
    : '';

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'header') {
      return (
        <View style={styles.groupHeader}>
          <Text style={styles.groupLabel}>{item.label}</Text>
          <Text style={styles.groupCount}>{item.count}</Text>
        </View>
      );
    }
    return (
      <LinkCard
        link={item.link}
        onOpen={id => router.push(`/links/${id}`)}
        onTogglePin={handleTogglePin}
      />
    );
  };

  const ListHeader = () => (
    <View style={styles.headerSection}>
      {/* Breadcrumb */}
      <View style={styles.breadcrumb}>
        <Text style={styles.breadcrumbText}>📚</Text>
        <Text style={styles.breadcrumbText}> Workspace</Text>
        <Ionicons name="chevron-forward" size={12} color={N.inkFaint} />
        <Text style={[styles.breadcrumbText, { color: N.ink }]}>Linkverse</Text>
      </View>

      {/* Title */}
      <View style={styles.titleRow}>
        <Text style={styles.titleEmoji}>🔖</Text>
        <Text style={styles.titleText}>Linkverse</Text>
      </View>

      {/* Subtitle */}
      <Text style={styles.subtitle}>
        {nonArchived.length} {nonArchived.length === 1 ? 'link' : 'links'}
        {lastSaved ? ` · last saved ${lastSaved}` : ''}
      </Text>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsContainer}
        onTouchStart={e => { swipeStartX.current = e.nativeEvent.pageX; }}
        onTouchEnd={e => {
          if (swipeStartX.current === null) return;
          const dx = e.nativeEvent.pageX - swipeStartX.current;
          swipeStartX.current = null;
          if (Math.abs(dx) < 50) return;
          const currentIdx = TABS.findIndex(t => t.id === activeTab);
          const nextIdx = dx < 0
            ? Math.min(currentIdx + 1, TABS.length - 1)
            : Math.max(currentIdx - 1, 0);
          setActiveTab(TABS[nextIdx].id);
        }}
      >
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={[styles.tab, activeTab === tab.id && styles.tabActive]}
          >
            <Text style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlatList
        data={visible.length === 0 ? [] : listItems}
        renderItem={renderItem}
        keyExtractor={(item, idx) =>
          item.type === 'header' ? `header-${item.label}` : `link-${item.link.id}-${idx}`
        }
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <View style={styles.emptyWrapper}>
            <EmptyState tab={activeTab} />
          </View>
        }
        contentContainerStyle={styles.listContent}
        removeClippedSubviews={false}
        maxToRenderPerBatch={20}
        windowSize={21}
        initialNumToRender={10}
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => router.push('/addlink')} activeOpacity={0.85}>
        <Ionicons name="add" size={18} color="#fff" />
        <Text style={styles.fabLabel}>New link</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.bg },

  // Header
  headerSection: { backgroundColor: N.bg },
  breadcrumb: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 2,
    gap: 2,
  },
  breadcrumbText: { fontSize: 16, color: N.inkMuted, fontWeight: '500' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 2,
    gap: 10,
  },
  titleEmoji: { fontSize: 38 },
  titleText: {
    fontSize: 36,
    fontWeight: '700',
    color: N.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    color: N.inkMuted,
    paddingHorizontal: 20,
    paddingBottom: 4,
    paddingTop: 2,
  },

  // Tabs
  tabsScroll: { borderBottomWidth: 1, borderBottomColor: N.rule },
  tabsContainer: { paddingHorizontal: 16, flexDirection: 'row', gap: 2 },
  tab: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  tabActive: { borderBottomColor: N.ink },
  tabLabel: { fontSize: 16, color: N.inkMuted, fontWeight: '500' },
  tabLabelActive: { color: N.ink, fontWeight: '600' },

  // Groups
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 6,
    gap: 4,
  },
  groupLabel: {
    fontSize: 13,
    color: N.inkMuted,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  groupCount: { fontSize: 13, color: N.inkFaint, marginLeft: 2 },

  // List
  listContent: { paddingBottom: 100, paddingHorizontal: 8 },

  // Empty
  emptyWrapper: { paddingTop: 40 },
  emptyState: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 20 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: N.ink, marginBottom: 4 },
  emptySubtitle: { fontSize: 16, color: N.inkMuted, textAlign: 'center' },

  // FAB
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    backgroundColor: N.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    shadowColor: N.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  fabLabel: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
