import { useIsFocused } from 'expo-router';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLinksPage, getLinksCount, updateLink, deleteLink } from '../../utils/db';
import type { LinksPageCursor } from '../../utils/db';
import { Alert, AppState, DeviceEventEmitter, FlatList, Text, View, Linking, Share } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link as LinkType } from '../../interfaces/interfaces';
import { MONO } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import { useResponsiveSize } from '../../utils/responsive';
import { getSavedDay } from '../../components/LinkCard';
import LargeTitle from '../../components/LargeTitle';
import SyncIndicator from '../../components/SyncIndicator';
import SegmentControl from '../../components/SegmentControl';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';
import FAB from '../../components/FAB';
import { TabView } from 'react-native-tab-view';
import { refreshExpiringImages } from '../../utils/refreshLinkImage';

type TabId = 'all' | 'pinned' | 'archive';
const TAB_KEYS: TabId[] = ['all', 'pinned', 'archive'];
const TAB_ROUTES = TAB_KEYS.map(key => ({ key }));
const PAGE_SIZE = 60;

const DAY_GROUPS = [
  { id: 'today' as const, labelKey: 'library.dayGroups.today' },
  { id: 'yesterday' as const, labelKey: 'library.dayGroups.yesterday' },
  { id: 'week' as const, labelKey: 'library.dayGroups.week' },
  { id: 'older' as const, labelKey: 'library.dayGroups.earlier' },
];

type ListItem =
  | { type: 'header'; label: string; count: number }
  | { type: 'link'; link: LinkType };

/** Tab filtering now happens in SQL (getLinksPage's `filter`, plan §7.3) —
 * this only groups an already-tab-filtered page of links by day. */
function groupByDay(links: LinkType[], t: (key: string) => string): ListItem[] {
  const groups = DAY_GROUPS.map(g => ({
    label: t(g.labelKey),
    items: links.filter(l => getSavedDay(l.createdAt) === g.id),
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
// They read the action handlers via a ref (updated in an effect, since
// they're only ever called from event-handler closures that run after
// commit — never read during render, so the one-render lag an effect
// introduces vs. a synchronous assignment doesn't matter here).
type SceneHandlers = {
  onTogglePin: (id: string, currentlyPinned: boolean) => void;
  onArchive: (id: string) => void;
  onShare: (link: LinkType) => void;
  onDelete: (id: string) => void;
};

// Stable across renders (no props/state captured) — hoisted so FlatList
// gets the same function reference every render, not just a memoized one.
function keyExtractor(item: ListItem): string {
  // Keying on id alone (previously `link-${id}-${idx}`): the index suffix
  // meant every row's key changed whenever a row was inserted/removed above
  // it, which defeats FlatList's view recycling for the whole list below
  // the change, not just the row that actually changed.
  return item.type === 'header' ? `header-${item.label}` : `link-${item.link.id}`;
}

/**
 * Each tab owns its own independently-paginated list (plan §7.3) — not one
 * shared array filtered 3 ways in JS. That matters: with a shared array, a
 * pinned-heavy library would have to page through mostly non-pinned rows
 * just to fill the Pinned tab, defeating the point of pagination. Tab
 * filtering happens in SQL (getLinksPage's `filter.tab`) instead.
 *
 * `refreshToken` is bumped by the parent (focus, app-state resume, db
 * switch, or after any mutation) to force a full reset back to page one —
 * the parent no longer hand-syncs optimistic updates across 3 independent
 * lists (archiving a link needs it to disappear from "All" and appear in
 * "Archive"); a DB-backed refetch is simple and always correct, at the cost
 * of a brief refetch instead of an instant cross-tab UI transition.
 */
function TabScene({ tab, insetsBottom, refreshToken, handlersRef }: {
  tab: TabId;
  insetsBottom: number;
  refreshToken: number;
  handlersRef: React.RefObject<SceneHandlers>;
}) {
  const T = useTheme();
  const { t } = useTranslation();
  const [links, setLinks] = useState<LinkType[]>([]);
  const [cursor, setCursor] = useState<LinksPageCursor | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const page = await getLinksPage({ limit: PAGE_SIZE, filter: { tab } });
        if (cancelled) return;
        setLinks(page.links);
        setCursor(page.nextCursor);
        setHasMore(page.nextCursor !== null);
      } catch {
        if (!cancelled) {
          setLinks([]);
          setCursor(null);
          setHasMore(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [tab, refreshToken]);

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    getLinksPage({ limit: PAGE_SIZE, cursor, filter: { tab } })
      .then((page) => {
        setLinks(prev => [...prev, ...page.links]);
        setCursor(page.nextCursor);
        setHasMore(page.nextCursor !== null);
      })
      .catch(() => {
        // Leave state as-is — the next scroll past the threshold retries.
      })
      .finally(() => setLoadingMore(false));
  }, [tab, cursor, hasMore, loadingMore]);

  const emptyMessage = useMemo(() => ({
    all: { emoji: '🌱', title: t('library.empty.all.title'), subtitle: t('library.empty.all.subtitle') },
    pinned: { emoji: '📌', title: t('library.empty.pinned.title'), subtitle: t('library.empty.pinned.subtitle') },
    archive: { emoji: '📦', title: t('library.empty.archive.title'), subtitle: t('library.empty.archive.subtitle') },
  }[tab]), [tab, t]);

  const items = useMemo(() => groupByDay(links, t), [links, t]);

  // No props/state captured beyond the stable handlersRef and stable
  // imports (router, Linking) — reading handlersRef.current fresh at call
  // time is the whole point of the ref, so this callback never needs to
  // change identity across renders.
  const renderItem = useCallback(({ item }: { item: ListItem }) => {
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
        onPin={() => handlersRef.current!.onTogglePin(link.id, !!link.pinned)}
        onArchive={() => handlersRef.current!.onArchive(link.id)}
        onShare={() => handlersRef.current!.onShare(link)}
        onDelete={() => handlersRef.current!.onDelete(link.id)}
      />
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [T]);

  return (
    <FlatList
      data={items}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={
        <View style={{ paddingTop: 60 }}>
          <EmptyState {...emptyMessage} />
        </View>
      }
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 100 + insetsBottom }}
      removeClippedSubviews={Platform.OS === 'android'}
      maxToRenderPerBatch={20}
      windowSize={21}
      initialNumToRender={10}
    />
  );
}

type SceneProps = { insetsBottom: number; refreshToken: number; handlersRef: React.RefObject<SceneHandlers> };

function AllScene({ insetsBottom, refreshToken, handlersRef }: SceneProps) {
  return <TabScene tab="all" insetsBottom={insetsBottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
}
function PinnedScene({ insetsBottom, refreshToken, handlersRef }: SceneProps) {
  return <TabScene tab="pinned" insetsBottom={insetsBottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
}
function ArchiveScene({ insetsBottom, refreshToken, handlersRef }: SceneProps) {
  return <TabScene tab="archive" insetsBottom={insetsBottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
}

export default function Index() {
  const T = useTheme();
  const [tabIndex, setTabIndex] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [visibleCount, setVisibleCount] = useState(0);
  const safeInsets = useSafeAreaInsets();
  const { insets } = useResponsiveSize();
  const { t } = useTranslation();
  const isFocused = useIsFocused();

  const activeTab = TAB_KEYS[tabIndex];

  const handlersRef = useRef<SceneHandlers>({
    onTogglePin: () => {},
    onArchive: () => {},
    onShare: () => {},
    onDelete: () => {},
  });

  const refresh = useCallback(() => setRefreshToken(v => v + 1), []);

  const handleTogglePin = async (id: string, currentlyPinned: boolean) => {
    try {
      await updateLink(id, { pinned: !currentlyPinned });
      refresh();
    } catch {
      Alert.alert(t('common.error'), t('errors.failedUpdate'));
    }
  };

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      refresh();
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
              refresh();
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
            }
          },
        },
      ]
    );
  };

  // Keep ref in sync with the latest handlers. Writing to a ref during
  // render (as this used to do, directly in the component body) is a React
  // anti-pattern that concurrent rendering can observe mid-render-pass; an
  // effect runs strictly after commit instead. Safe here specifically
  // because these are only ever called from event-handler closures (a
  // row's onPin/onArchive/etc.), which by definition run after commit —
  // never read during render.
  useEffect(() => {
    handlersRef.current = {
      onTogglePin: handleTogglePin,
      onArchive: handleArchiveLink,
      onShare: handleShareLink,
      onDelete: handleDeleteLink,
    };
  });

  useEffect(() => {
    // Stale-link checking used to run here too (checkStaleLinks + a second
    // fetch to pick up its writes), on every focus. It's now only the
    // existing background task's job (utils/backgroundLinkChecker.ts) — see
    // plan §7.6.
    if (isFocused) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  useEffect(() => {
    // Re-scrape previews whose signed CDN URL (Instagram/fbcdn, S3, ...) has
    // expired or is about to. Self-throttled to once per 12h; reload the list
    // only if something actually changed.
    const refreshImages = () => {
      refreshExpiringImages().then((n) => { if (n > 0) refresh(); }).catch(() => {});
    };
    refreshImages();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
        refreshImages();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload when the active per-user database switches (sign in / out / account change).
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('db:switched', refresh);
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A paginated list only knows "how many have loaded so far" — a separate
  // COUNT(*) (index-backed by plan §7.1) keeps the header honest without
  // loading every row just to count them.
  useEffect(() => {
    let cancelled = false;
    getLinksCount({ tab: activeTab }).then((c) => { if (!cancelled) setVisibleCount(c); }).catch(() => {});
    return () => { cancelled = true; };
  }, [activeTab, refreshToken]);

  return (
    <View style={{ flex: 1, backgroundColor: T.canvas, paddingTop: safeInsets.top }}>
      <LargeTitle
        title={t('tabs.library')}
        subtitle={visibleCount === 1 ? t('library.linksSaved', { count: 1 }) : t('library.linksSaved', { count: visibleCount })}
        right={<SyncIndicator />}
      />

      <SegmentControl
        tabs={[t('library.segments.all'), t('library.segments.pinned'), t('library.segments.archive')]}
        selectedIndex={tabIndex}
        onSelect={(idx) => setTabIndex(idx)}
      />

      <TabView
        navigationState={{ index: tabIndex, routes: TAB_ROUTES }}
        renderScene={({ route }) => {
          const tab = route.key as TabId;
          if (tab === 'all') return <AllScene insetsBottom={insets.bottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
          if (tab === 'pinned') return <PinnedScene insetsBottom={insets.bottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
          return <ArchiveScene insetsBottom={insets.bottom} refreshToken={refreshToken} handlersRef={handlersRef} />;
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
