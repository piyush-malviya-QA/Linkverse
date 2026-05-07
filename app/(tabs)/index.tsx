import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { Link, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, FAB, SegmentedButtons, useTheme } from 'react-native-paper';
import { images } from '../../constants/images';
import { LinkCard } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces';
import { checkLinkStatus } from '../../utils/linkChecker';
import { lightTheme, darkTheme } from '../../constants/theme';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function repingStaleLinks(links: LinkType[], fileUri: string) {
  const now = Date.now();
  const stale = links.filter(link => {
    const savedAt = link.createdAt ? new Date(link.createdAt).getTime() : 0;
    return (link.status ?? 'unknown') !== 'ok' || now - savedAt > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return;

  const updates = await Promise.all(
    stale.map(async (link) => {
      const { status } = await checkLinkStatus(link.url);
      return { id: link.id, status };
    })
  );

  const changed = updates.filter(u => {
    const original = links.find(l => l.id === u.id);
    return original && (original.status ?? 'unknown') !== u.status;
  });

  if (changed.length === 0) return;

  const updated = links.map(link => {
    const change = changed.find(c => c.id === link.id);
    return change ? { ...link, status: change.status } : link;
  });

  await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updated));
}

const EmptyState = () => {
  const theme = useTheme();
  return (
    <View style={[styles.emptyState, { backgroundColor: theme.colors.background }]}>
      <Image source={images.logo} style={styles.emptyLogo} resizeMode="contain" />
      <Text style={[styles.emptyTitle, { color: theme.colors.onSurface }]}>No links yet</Text>
      <Text style={[styles.emptySubtitle, { color: theme.colors.onSurfaceVariant }]}>
        Add your first link to get started!
      </Text>
      <Link href="/addlink" asChild>
        <Button mode="contained" style={styles.emptyButton}>Add Link</Button>
      </Link>
    </View>
  );
};

export default function Index() {
  const [activeTab, setActiveTab] = useState('all');
  const [links, setLinks] = useState<LinkType[]>([]);
  const isFocused = useIsFocused();
  const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastFileModifiedRef = useRef<number>(0);
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  const fetchLinks = async () => {
    try {
      const fileUri = FileSystem.documentDirectory + 'links.json';
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      if (!fileInfo.exists) { setLinks([]); return; }
      const fileContent = await FileSystem.readAsStringAsync(fileUri);
      setLinks(JSON.parse(fileContent));
    } catch {
      setLinks([]);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    try {
      const fileUri = FileSystem.documentDirectory + 'links.json';
      const updatedLinks = links.filter(link => link.id !== linkId);
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
      setLinks(updatedLinks);
    } catch {
      Alert.alert('Error', 'Failed to delete link');
    }
  };

  const checkForUpdates = async () => {
    try {
      const fileUri = FileSystem.documentDirectory + 'links.json';
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      if (fileInfo.exists && fileInfo.modificationTime) {
        const modTime = fileInfo.modificationTime * 1000;
        if (modTime !== lastFileModifiedRef.current) {
          lastFileModifiedRef.current = modTime;
          await fetchLinks();
        }
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (isFocused) {
      fetchLinks();
      const fileUri = FileSystem.documentDirectory + 'links.json';
      FileSystem.readAsStringAsync(fileUri)
        .then(content => JSON.parse(content) as LinkType[])
        .then(loaded => repingStaleLinks(loaded, fileUri))
        .catch(() => { /* silent — re-ping is best-effort */ });
      refreshIntervalRef.current = setInterval(checkForUpdates, 2000);
      return () => {
        if (refreshIntervalRef.current) {
          clearInterval(refreshIntervalRef.current);
          refreshIntervalRef.current = null;
        }
      };
    } else {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = null;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  const getFilteredLinks = () => {
    if (activeTab === 'today') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);
      return links.filter(link => {
        const d = link.createdAt ? new Date(link.createdAt) : new Date(parseInt(link.id));
        return d >= todayStart && d <= todayEnd;
      });
    }
    return links;
  };

  const filteredLinks = getFilteredLinks();

  const renderHeader = () => (
    <View style={styles.header}>
      <Text style={[styles.title, { color: theme.colors.onSurface }]}>Linkverse</Text>
      <Text style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}>
        {links.length} {links.length === 1 ? 'link' : 'links'} saved
      </Text>
      <View style={[styles.tabsContainer, { backgroundColor: theme.colors.surfaceVariant }]}>
        <SegmentedButtons
          value={activeTab}
          onValueChange={setActiveTab}
          buttons={[
            { value: 'all', label: `All (${links.length})`, icon: 'link' },
            { value: 'today', label: `Today (${getFilteredLinks().length === links.length ? links.filter(l => { const d = l.createdAt ? new Date(l.createdAt) : new Date(parseInt(l.id)); const s = new Date(); s.setHours(0,0,0,0); return d >= s; }).length : filteredLinks.length})`, icon: 'calendar-today' },
          ]}
          style={styles.segmentedButtons}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top', 'left', 'right']}>
      <FlatList
        data={filteredLinks}
        renderItem={({ item }) => (
          <LinkCard
            link={item}
            onDelete={handleDeleteLink}
            onSelect={(id) => router.push(`/links/${id}`)}
          />
        )}
        keyExtractor={item => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={<EmptyState />}
        contentContainerStyle={[styles.listContent, { backgroundColor: theme.colors.background }]}
        removeClippedSubviews={false}
        maxToRenderPerBatch={20}
        windowSize={21}
        initialNumToRender={10}
      />
      <FAB
        icon="plus"
        style={[styles.fab, { backgroundColor: theme.colors.primary }]}
        onPress={() => router.push('/addlink')}
        label="Add Link"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 12,
  },
  tabsContainer: {
    borderRadius: 12,
    padding: 4,
    marginBottom: 4,
  },
  segmentedButtons: {
    backgroundColor: 'transparent',
  },
  listContent: {
    paddingBottom: 100,
    paddingTop: 4,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyLogo: {
    width: 120,
    height: 120,
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 32,
  },
  emptyButton: { marginTop: 8 },
  fab: {
    position: 'absolute',
    margin: 16,
    right: 0,
    bottom: 0,
  },
});
