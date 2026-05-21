import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getLinks, updateLink, deleteLink } from '../../utils/db';
import { Alert, AppState, FlatList, Text, TouchableOpacity, View, Linking, Share } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link as LinkType } from '../../interfaces/interfaces';
import { N, MONO } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import { checkStaleLinks } from '../../utils/linkCheckerScheduler';
import { getSavedDay } from '../../components/LinkCard';
import LargeTitle from '../../components/LargeTitle';
import SegmentControl from '../../components/SegmentControl';
import LinkRow from '../../components/LinkRow';
import EmptyState from '../../components/EmptyState';
import FAB from '../../components/FAB';

type TabId = 'all' | 'pinned' | 'archive';
const TAB_KEYS: TabId[] = ['all', 'pinned', 'archive'];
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

const EMPTY_MESSAGES: Record<TabId, { emoji: string; title: string; subtitle: string }> = {
  all: { emoji: '🌱', title: 'Nothing here', subtitle: 'Tap + to save your first link.' },
  pinned: { emoji: '📌', title: 'Nothing here', subtitle: 'Pin a link to keep it close.' },
  archive: { emoji: '📦', title: 'Nothing here', subtitle: 'Archived links will appear here.' },
};

export default function Index() {
  const [tabIndex, setTabIndex] = useState(0);
  const [links, setLinks] = useState<LinkType[]>([]);
  const safeInsets = useSafeAreaInsets();
  const { insets } = useResponsiveSize();
  const isFocused = useIsFocused();

  const activeTab = TAB_KEYS[tabIndex];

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

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      setLinks(prev => prev.filter(l => l.id !== id));
    } catch {
      Alert.alert('Error', 'Failed to archive link');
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
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert('Error', 'Failed to delete link');
            }
          },
        },
      ]
    );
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

  const listItems = buildListItems(links, activeTab);
  const visibleCount = listItems.filter(i => i.type === 'link').length;

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'header') {
      return (
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 6,
          backgroundColor: N.panel,
          borderBottomWidth: 1,
          borderBottomColor: N.line,
        }}>
          <Text style={{
            fontSize: 12,
            color: N.muted,
            fontWeight: '600',
            letterSpacing: 0.48,
            textTransform: 'uppercase',
            fontFamily: MONO,
          }}>
            {item.label} · {item.count}
          </Text>
        </View>
      );
    }
    return (
      <LinkRow
        link={item.link}
        onPress={() => router.push(`/links/${item.link.id}`)}
        onOpen={() => Linking.openURL(item.link.url)}
        isPinned={item.link.pinned}
        onPin={() => handleTogglePin(item.link.id)}
        onArchive={() => handleArchiveLink(item.link.id)}
        onShare={() => handleShareLink(item.link)}
        onDelete={() => handleDeleteLink(item.link.id)}
      />
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: N.canvas, paddingTop: safeInsets.top, paddingBottom: safeInsets.bottom }}>
      <LargeTitle
        title="Library"
        subtitle={visibleCount === 1 ? '1 link saved' : `${visibleCount.toLocaleString()} links saved`}
      />

      <SegmentControl
        tabs={['All', 'Pinned', 'Archive']}
        selectedIndex={tabIndex}
        onSelect={(idx) => setTabIndex(idx)}
      />

      <FlatList
        data={listItems}
        renderItem={renderItem}
        keyExtractor={(item, idx) =>
          item.type === 'header' ? `header-${item.label}` : `link-${item.link.id}-${idx}`
        }
        ListEmptyComponent={
          <View style={{ paddingTop: 60 }}>
            <EmptyState {...EMPTY_MESSAGES[activeTab]} />
          </View>
        }
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 100 + insets.bottom }}
        removeClippedSubviews={false}
        maxToRenderPerBatch={20}
        windowSize={21}
        initialNumToRender={10}
      />

      <View style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
        <FAB onPress={() => router.push('/addlink')} />
      </View>
    </View>
  );
}
