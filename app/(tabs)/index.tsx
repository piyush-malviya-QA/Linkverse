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
import * as Notifications from 'expo-notifications';
import { LinkCard, getSavedDay } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces';
import { checkLinkStatus } from '../../utils/linkChecker';
import { N } from '../../constants/theme';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DEADLINE_OFFSET_MS = 25_000;

async function repingStaleLinks(links: LinkType[]): Promise<number> {
  const now = Date.now();
  const stale = links.filter(link => {
    if (link.ignored) return false;
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now - lastChecked > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return 0;

  const BATCH_SIZE = 5;
  const DELAY_MS = 1000;
  const deadline = now + DEADLINE_OFFSET_MS;

  let newDeadCount = 0;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;

    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        const { status } = await checkLinkStatus(link.url);
        const lastCheckedAt = new Date().toISOString();
        const changes: Partial<LinkType> = { lastCheckedAt };
        if ((link.status ?? 'unknown') !== status) changes.status = status;
        if (status === 'dead' && link.status !== 'dead') newDeadCount++;
        await updateLink(link.id, changes);
      })
    );
    if (i + BATCH_SIZE < stale.length) {
      await new Promise(resolve => setTimeout(resolve, DELAY_MS));
    }
  }

  return newDeadCount;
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
        .then(async loaded => {
          const deadCount = await repingStaleLinks(loaded);
          if (deadCount > 0) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: 'Links went dead',
                body: `${deadCount} link${deadCount > 1 ? 's' : ''} you saved ${deadCount > 1 ? 'are' : 'is'} no longer reachable.`,
                data: { type: 'deadLinks', count: deadCount },
              },
              trigger: null,
            });
          }
        })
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
  const deadCount = links.filter(l => l.status === 'dead' && !l.ignored).length;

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
      {/* Compact single-row header */}
      <View style={styles.compactHeader}>
        <Text style={styles.compactTitle}>🔖 Linkverse</Text>
        <TouchableOpacity onPress={() => router.push('/deadlinks')} style={styles.deadPill}>
          <Text style={styles.deadPillText}>Dead links</Text>
          {deadCount > 0 && (
            <View style={styles.deadPillBadge}>
              <Text style={styles.deadPillBadgeText}>{deadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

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
        {TABS.map(tab => {
          const count =
            tab.id === 'all' ? nonArchived.length :
            tab.id === 'archive' ? links.filter(l => l.state === 'archived').length :
            null;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[styles.tab, activeTab === tab.id && styles.tabActive]}
            >
              <Text style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>
                {tab.label}{count !== null ? ` (${count})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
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
  container: { flex: 1, backgroundColor: '#f5f4f1' },

  // Header
  headerSection: { backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e8e7e3' },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  compactTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2d2a26',
    letterSpacing: -0.3,
  },
  deadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  deadPillText: { fontSize: 12, color: '#dc2626', fontWeight: '600' },
  deadPillBadge: {
    backgroundColor: '#dc2626',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  deadPillBadgeText: { fontSize: 10, color: '#fff', fontWeight: '700' },
  compactMeta: {
    fontSize: 13,
    color: '#9c9a94',
  },

  // Tabs
  tabsScroll: { paddingVertical: 10 },
  tabsContainer: { paddingHorizontal: 12, flexDirection: 'row', gap: 6 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabActive: { backgroundColor: '#2563eb' },
  tabLabel: { fontSize: 14, color: '#767468', fontWeight: '500' },
  tabLabelActive: { color: '#ffffff', fontWeight: '600' },

  // Groups
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 20,
    paddingBottom: 8,
    gap: 6,
  },
  groupLabel: {
    fontSize: 12,
    color: '#767468',
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  groupCount: { fontSize: 12, color: '#9c9a94', marginLeft: 2 },

  // List
  listContent: { paddingBottom: 100, paddingHorizontal: 12, paddingTop: 8 },

  // Empty
  emptyWrapper: { paddingTop: 60 },
  emptyState: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 20 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#2d2a26', marginBottom: 6 },
  emptySubtitle: { fontSize: 15, color: '#767468', textAlign: 'center' },

  // FAB
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  fabLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
