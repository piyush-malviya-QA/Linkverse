import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { getLinks, updateLink, deleteLink } from '../../utils/db';
import { ydoc } from '../../utils/yjs/ydoc';
import { Alert, AppState, FlatList, Text, View, Linking, Share } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link as LinkType } from '../../interfaces/interfaces';
import { MONO } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import { useResponsiveSize } from '../../utils/responsive';
import { checkStaleLinks } from '../../utils/linkCheckerScheduler';
import { getSavedDay } from '../../components/LinkCard';
import LargeTitle from '../../components/LargeTitle';
import SegmentControl from '../../components/SegmentControl';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';
import FAB from '../../components/FAB';
import { TabView } from 'react-native-tab-view';

type TabId = 'all' | 'pinned' | 'archive';
const TAB_KEYS: TabId[] = ['all', 'pinned', 'archive'];
const TAB_ROUTES = TAB_KEYS.map(key => ({ key }));

const DAY_GROUPS = [
  { id: 'today' as const, labelKey: 'library.dayGroups.today' },
  { id: 'yesterday' as const, labelKey: 'library.dayGroups.yesterday' },
  { id: 'week' as const, labelKey: 'library.dayGroups.week' },
  { id: 'older' as const, labelKey: 'library.dayGroups.earlier' },
];

type ListItem =
  | { type: 'header'; label: string; count: number }
  | { type: 'link'; link: LinkType };

function buildListItems(links: LinkType[], tab: TabId, t: (key: string, options?: Record<string, unknown>) => string): ListItem[] {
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
    label: t(g.labelKey),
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

// Scene components defined outside to prevent remounting on parent re-render.
// They read live data and handlers via a ref passed as prop.
type SceneHandlers = {
  links: LinkType[];
  insets: { bottom: number };
  onTogglePin: (id: string) => void;
  onArchive: (id: string) => void;
  onShare: (link: LinkType) => void;
  onDelete: (id: string) => void;
};

function TabScene({ tab, handlersRef }: { tab: TabId; handlersRef: React.RefObject<SceneHandlers> }) {
  const T = useTheme();
  const { t } = useTranslation();
  const h = handlersRef.current!;
  const items = buildListItems(h.links, tab, t);

  const EMPTY_MESSAGES: Record<TabId, { emoji: string; title: string; subtitle: string }> = {
    all: { emoji: '🌱', title: t('library.empty.all.title'), subtitle: t('library.empty.all.subtitle') },
    pinned: { emoji: '📌', title: t('library.empty.pinned.title'), subtitle: t('library.empty.pinned.subtitle') },
    archive: { emoji: '📦', title: t('library.empty.archive.title'), subtitle: t('library.empty.archive.subtitle') },
  };

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'header') {
      return (
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: 10,
          marginHorizontal: 16, marginTop: 20, marginBottom: 8,
        }}>
          <Text style={{
            fontFamily: MONO, fontSize: 10, fontWeight: '600',
            letterSpacing: 1.8, textTransform: 'uppercase', color: T.ink3,
          }}>
            {item.label}
          </Text>
          <View style={{ flex: 1, height: 1, backgroundColor: T.hairline }} />
          <Text style={{ fontFamily: MONO, fontSize: 10, color: T.ink3 }}>
            {item.count}
          </Text>
        </View>
      );
    }
    const { link } = item;
    return (
      <LinkRow
        link={link}
        onPress={() => router.push(`/links/${link.id}`)}
        onOpen={() => Linking.openURL(link.url)}
        isPinned={link.pinned}
        onPin={() => handlersRef.current!.onTogglePin(link.id)}
        onArchive={() => handlersRef.current!.onArchive(link.id)}
        onShare={() => handlersRef.current!.onShare(link)}
        onDelete={() => handlersRef.current!.onDelete(link.id)}
      />
    );
  };

  return (
    <FlatList
      data={items}
      renderItem={renderItem}
      keyExtractor={(item, idx) =>
        item.type === 'header' ? `header-${item.label}` : `link-${(item as any).link.id}-${idx}`
      }
      ListEmptyComponent={
        <View style={{ paddingTop: 60 }}>
          <EmptyState {...EMPTY_MESSAGES[tab]} />
        </View>
      }
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 100 + h.insets.bottom }}
      removeClippedSubviews={false}
      maxToRenderPerBatch={20}
      windowSize={21}
      initialNumToRender={10}
    />
  );
}

function AllScene({ handlersRef }: { handlersRef: React.RefObject<SceneHandlers> }) {
  return <TabScene tab="all" handlersRef={handlersRef} />;
}
function PinnedScene({ handlersRef }: { handlersRef: React.RefObject<SceneHandlers> }) {
  return <TabScene tab="pinned" handlersRef={handlersRef} />;
}
function ArchiveScene({ handlersRef }: { handlersRef: React.RefObject<SceneHandlers> }) {
  return <TabScene tab="archive" handlersRef={handlersRef} />;
}

export default function Index() {
  const T = useTheme();
  const [tabIndex, setTabIndex] = useState(0);
  const [links, setLinks] = useState<LinkType[]>([]);
  const safeInsets = useSafeAreaInsets();
  const { insets } = useResponsiveSize();
  const { t } = useTranslation();
  const isFocused = useIsFocused();

  const activeTab = TAB_KEYS[tabIndex];

  const handlersRef = useRef<SceneHandlers>({
    links,
    insets,
    onTogglePin: () => {},
    onArchive: () => {},
    onShare: () => {},
    onDelete: () => {},
  });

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
      Alert.alert(t('common.error'), t('errors.failedUpdate'));
    }
  };

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      setLinks(prev => prev.filter(l => l.id !== id));
    } catch {
      Alert.alert(t('common.error'), t('errors.failedArchive'));
    }
  };

  const handleShareLink = async (link: LinkType) => {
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
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
            }
          },
        },
      ]
    );
  };

  // Keep ref in sync with latest state/handlers on every render
  handlersRef.current = {
    links,
    insets,
    onTogglePin: handleTogglePin,
    onArchive: handleArchiveLink,
    onShare: handleShareLink,
    onDelete: handleDeleteLink,
  };

  useEffect(() => {
    if (isFocused) {
      fetchLinks();
      checkStaleLinks({ now: new Date(), deadlineMs: 25_000, notifyOnDead: true })
        .then(() => fetchLinks())
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') fetchLinks();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh whenever a remote sync update lands while this screen is mounted.
  useEffect(() => {
    const handler = (_update: Uint8Array, origin: unknown) => {
      if (origin !== 'local' && origin !== 'seed') fetchLinks();
    };
    ydoc.on('update', handler);
    return () => ydoc.off('update', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allItems = buildListItems(links, activeTab, t);
  const visibleCount = allItems.filter(i => i.type === 'link').length;

  return (
    <View style={{ flex: 1, backgroundColor: T.canvas, paddingTop: safeInsets.top }}>
      <LargeTitle
        title={t('tabs.library')}
        subtitle={visibleCount === 1 ? t('library.linksSaved', { count: 1 }) : t('library.linksSaved', { count: visibleCount })}
      />

      <SegmentControl
        tabs={[t('library.segments.all'), t('library.segments.pinned'), t('library.segments.archive')]}
        selectedIndex={tabIndex}
        onSelect={(idx) => setTabIndex(idx)}
      />

      <TabView
        navigationState={{ index: tabIndex, routes: TAB_ROUTES }}
        renderScene={({ route }) => {
          if (route.key === 'all') return <AllScene handlersRef={handlersRef} />;
          if (route.key === 'pinned') return <PinnedScene handlersRef={handlersRef} />;
          return <ArchiveScene handlersRef={handlersRef} />;
        }}
        onIndexChange={setTabIndex}
        renderTabBar={() => null}
      />

      <View style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
        <FAB onPress={() => router.push('/addlink')} />
      </View>
    </View>
  );
}
