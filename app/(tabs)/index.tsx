import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getLinks, updateLink } from '../../utils/db';
import {
  Alert,
  AppState,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { LinkCard, getSavedDay } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces';
import { checkLinkStatus } from '../../utils/linkChecker';
import { N } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import { getTodaysPicks } from '../../utils/resurfaceEngine';
import { TabView } from 'react-native-tab-view';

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

type TabId = 'all' | 'pinned' | 'archive';

const TAB_KEYS: TabId[] = ['all', 'pinned', 'archive'];

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'archive', label: 'Archive' },
];

const TAB_ROUTES = TAB_KEYS.map(key => ({ key }));

const DAY_GROUPS = [
  { id: 'today' as const, label: 'Today' },
  { id: 'yesterday' as const, label: 'Yesterday' },
  { id: 'week' as const, label: 'This week' },
  { id: 'older' as const, label: 'Earlier' },
];

type ListItem =
  | { type: 'header'; label: string; count: number }
  | { type: 'link'; link: LinkType };

function buildListItems(links: LinkType[], tab: TabId): ListItem[] {
  let visible: LinkType[];
  switch (tab) {
    case 'pinned':
      visible = links.filter(l => l.pinned);
      break;
    case 'archive':
      visible = links.filter(l => l.state === 'archived');
      break;
    default:
      visible = links.filter(l => l.state !== 'archived');
  }

  const groups = DAY_GROUPS.map(g => ({
    label: g.label,
    items: visible.filter(l => getSavedDay(l.createdAt) === g.id),
  })).filter(g => g.items.length > 0);

  const items: ListItem[] = [];
  for (const group of groups) {
    items.push({ type: 'header', label: group.label, count: group.items.length });
    for (const link of group.items) {
      items.push({ type: 'link', link });
    }
  }
  return items;
}

function EmptyState({ tab }: { tab: TabId }) {
  const messages: Record<TabId, string> = {
    all: 'Tap + to save your first link.',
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

type TabSceneProps = {
  tab: TabId;
  links: LinkType[];
  onTogglePin: (id: string) => void;
  insets: { bottom: number };
};

function TabScene({ tab, links, onTogglePin, insets }: TabSceneProps) {
  const listItems = buildListItems(links, tab);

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
        onTogglePin={onTogglePin}
      />
    );
  };

  return (
    <FlatList
      data={listItems.length === 0 ? [] : listItems}
      renderItem={renderItem}
      keyExtractor={(item, idx) =>
        item.type === 'header' ? `header-${item.label}` : `link-${item.link.id}-${idx}`
      }
      ListEmptyComponent={
        <View style={styles.emptyWrapper}>
          <EmptyState tab={tab} />
        </View>
      }
      contentContainerStyle={[styles.listContent, { paddingBottom: 80 + insets.bottom }]}
      removeClippedSubviews={false}
      maxToRenderPerBatch={20}
      windowSize={21}
      initialNumToRender={10}
    />
  );
}

export default function Index() {
  const [tabIndex, setTabIndex] = useState(0);
  const [links, setLinks] = useState<LinkType[]>([]);
  const [todaysCount, setTodaysCount] = useState(0);
  const { insets, scale, isSmall } = useResponsiveSize();
  const isFocused = useIsFocused();
  const { width } = useWindowDimensions();

  const activeTab = TAB_KEYS[tabIndex];

  const fetchLinks = async () => {
    try {
      const data = await getLinks();
      setLinks(data);
      setTodaysCount(getTodaysPicks(data).length);
    } catch {
      setLinks([]);
      setTodaysCount(0);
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

  // Refetch when the app returns to foreground. ShareDialogActivity writes to
  // SQLite from a separate Android Activity, but useIsFocused only tracks
  // navigation focus — it doesn't fire on Activity background→foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') fetchLinks();
    });
    return () => sub.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nonArchived = links.filter(l => l.state !== 'archived');
  const deadCount = links.filter(l => l.status === 'dead' && !l.ignored).length;

  const renderScene = ({ route }: { route: { key: string } }) => (
    <TabScene
      tab={route.key as TabId}
      links={links}
      onTogglePin={handleTogglePin}
      insets={insets}
    />
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Compact header */}
      <View style={styles.headerSection}>
        <View style={styles.compactHeader}>
          <Text style={styles.compactTitle}>Linkverse</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={() => router.push('/resurface' as any)} style={styles.resurfacePill}>
              <Ionicons name="sparkles-outline" size={12} color={N.accent} />
              <Text style={styles.resurfacePillText}>Resurface</Text>
              {todaysCount > 0 && (
                <View style={styles.resurfaceBadge}>
                  <Text style={styles.resurfaceBadgeText}>{todaysCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/deadlinks')} style={styles.deadPill}>
              <Text style={styles.deadPillText}>Dead links</Text>
              {deadCount > 0 && (
                <View style={styles.deadPillBadge}>
                  <Text style={styles.deadPillBadgeText}>{deadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Tab bar */}
        <View style={styles.tabsContainer}>
          {TABS.map((tab, i) => {
            const count =
              tab.id === 'all' ? nonArchived.length :
              tab.id === 'archive' ? links.filter(l => l.state === 'archived').length :
              null;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setTabIndex(i)}
                style={[styles.tab, activeTab === tab.id && styles.tabActive]}
              >
                <Text style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>
                  {tab.label}{count !== null ? ` (${count})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Swipeable tab content */}
      <TabView
        navigationState={{ index: tabIndex, routes: TAB_ROUTES }}
        renderScene={renderScene}
        onIndexChange={setTabIndex}
        renderTabBar={() => null}
        initialLayout={{ width }}
      />

      {/* FAB */}
      <TouchableOpacity style={[styles.fab, { bottom: 16 + insets.bottom }]} onPress={() => router.push('/addlink')} activeOpacity={0.85}>
        <Ionicons name="add" size={18} color="#fff" />
        <Text style={styles.fabLabel}>New link</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.bg },

  // Header
  headerSection: { backgroundColor: N.surface, borderBottomWidth: 1, borderBottomColor: N.border },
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
    color: N.ink,
    letterSpacing: -0.3,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resurfacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  resurfacePillText: { fontSize: 12, color: N.accent, fontWeight: '600' },
  resurfaceBadge: {
    backgroundColor: N.accent,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  resurfaceBadgeText: { fontSize: 10, color: '#fff', fontWeight: '700' },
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
    color: N.inkFaint,
  },

  // Tabs
  tabsContainer: { paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', gap: 6 },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabActive: { backgroundColor: N.accent },
  tabLabel: { fontSize: 14, color: N.inkMuted, fontWeight: '500' },
  tabLabelActive: { color: N.surface, fontWeight: '600' },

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
    color: N.inkMuted,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  groupCount: { fontSize: 12, color: N.inkFaint, marginLeft: 2 },

  // List
  listContent: { paddingHorizontal: 12, paddingTop: 8 },

  // Empty
  emptyWrapper: { paddingTop: 60 },
  emptyState: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 20 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: N.ink, marginBottom: 6 },
  emptySubtitle: { fontSize: 15, color: N.inkMuted, textAlign: 'center' },

  // FAB
  fab: {
    position: 'absolute',
    right: 16,
    backgroundColor: N.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    shadowColor: N.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  fabLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
