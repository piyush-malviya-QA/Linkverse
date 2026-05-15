import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getLinks, deleteLinks } from '../utils/db';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType } from '../interfaces/interfaces';
import { N } from '../constants/theme';
import { getSavedAtLabel } from '../components/LinkCard';
import { useResponsiveSize } from '../utils/responsive';

export default function DeadLinks() {
  const [links, setLinks] = useState<LinkType[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const isFocused = useIsFocused();
  const { insets } = useResponsiveSize();

  const fetchLinks = async () => {
    try {
      const all = await getLinks();
      setLinks(all.filter(l => l.status === 'dead' && !l.ignored));
    } catch {
      setLinks([]);
    }
  };

  useEffect(() => {
    if (isFocused) fetchLinks();
  }, [isFocused]);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === links.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(links.map(l => l.id)));
    }
  };

  const handleDeleteSelected = () => {
    const count = selectedIds.size;
    Alert.alert(
      'Delete Dead Links',
      `Delete ${count} link${count > 1 ? 's' : ''}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLinks([...selectedIds]);
              setLinks(prev => prev.filter(l => !selectedIds.has(l.id)));
              setSelectedIds(new Set());
            } catch {
              Alert.alert('Error', 'Failed to delete links');
            }
          },
        },
      ]
    );
  };

  const allSelected = links.length > 0 && selectedIds.size === links.length;
  const someSelected = selectedIds.size > 0;

  const renderItem = ({ item }: { item: LinkType }) => {
    const isSelected = selectedIds.has(item.id);
    const faviconUri = item.favicon?.startsWith('http')
      ? item.favicon
      : `https://www.google.com/s2/favicons?domain=${item.domain}&sz=32`;
    const savedAt = getSavedAtLabel(item.createdAt);

    return (
      <View style={styles.row}>
        <TouchableOpacity onPress={() => toggleSelect(item.id)} style={styles.checkbox}>
          <Ionicons
            name={isSelected ? 'checkbox' : 'square-outline'}
            size={22}
            color={isSelected ? N.accent : N.inkFaint}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push(`/links/${item.id}`)}
          style={styles.rowContent}
          activeOpacity={0.75}
        >
          <Image source={{ uri: faviconUri }} style={styles.favicon} />
          <View style={styles.textCol}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {item.domain} · {savedAt}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={N.inkFaint} />
        </TouchableOpacity>
      </View>
    );
  };

  if (links.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
            <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
            <Text style={styles.headerBackText}>Linkverse</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.emptyScroll} contentContainerStyle={styles.emptyStateCenter} showsVerticalScrollIndicator={false}>
          <Text style={styles.emptyEmoji}>🎉</Text>
          <Text style={styles.emptyTitle}>No dead links</Text>
          <Text style={styles.emptySubtitle}>All your saved links are healthy.</Text>

          <View style={[styles.infoCard, styles.infoCardCentered]}>
            <View style={styles.infoContent}>
              <Text style={styles.infoTitle}>How dead links are detected</Text>
              <Text style={styles.infoText}>
                Any link that is found dead is moved here. Links older than 7 days are rechecked
                automatically. A link is marked dead when the server returns 404 (Not Found),
                410 (Gone), a 5xx error, or the connection times out.
              </Text>
              <Text style={styles.infoTitle}>What you can do</Text>
              <Text style={styles.infoText}>
                Tap any link to view its detail page, where you'll find a{' '}
                <Text style={styles.infoBold}>View archived version</Text> button that opens the
                page from web.archive.org — the Internet Archive's Wayback Machine, if Available.
              </Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
          <Text style={styles.headerBackText}>Linkverse</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={toggleSelectAll} style={styles.selectAllBtn}>
          <Text style={styles.selectAllText}>{allSelected ? 'Deselect all' : 'Select all'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.subHeader}>
        <Text style={styles.subHeaderTitle}>Dead Links</Text>
        <Text style={styles.subHeaderCount}>{links.length}</Text>
      </View>

      <FlatList
        data={links}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.listContent, { paddingBottom: 80 + insets.bottom }]}
      />

      {someSelected && (
        <View style={[styles.footer, { bottom: 8 + insets.bottom }]}>
          <Text style={styles.footerCount}>{selectedIds.size} selected</Text>
          <TouchableOpacity onPress={handleDeleteSelected} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={16} color="#fff" />
            <Text style={styles.deleteBtnText}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: N.border,
  },
  headerBack: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6, borderRadius: 6 },
  headerBackText: { fontSize: 15, color: N.inkMuted, fontWeight: '500' },
  selectAllBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  selectAllText: { fontSize: 14, color: N.accent, fontWeight: '600' },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 4,
    gap: 8,
  },
  subHeaderTitle: { fontSize: 22, fontWeight: '700', color: '#dc2626' },
  subHeaderCount: { fontSize: 14, color: N.inkFaint, fontWeight: '500' },
  infoCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  infoContent: { flex: 1 },
  infoTitle: { fontSize: 13, fontWeight: '700', color: '#1e40af', marginBottom: 4, marginTop: 8 },
  infoText: { fontSize: 13, lineHeight: 20, color: '#1e3a5f' },
  infoBold: { fontWeight: '700', color: '#1e40af' },
  listContent: { paddingHorizontal: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#faf9f7',
    borderRadius: 10,
    paddingVertical: 8,
    paddingRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: N.border,
  },
  checkbox: { padding: 10 },
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  favicon: { width: 20, height: 20, borderRadius: 4, flexShrink: 0 },
  textCol: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '600', color: N.ink },
  subtitle: { fontSize: 12, color: N.inkMuted, marginTop: 2 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyScroll: { flex: 1 },
  emptyStateCenter: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  infoCardCentered: { marginTop: 24, width: '100%' },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '600', color: N.ink, marginBottom: 6 },
  emptySubtitle: { fontSize: 15, color: N.inkMuted, textAlign: 'center' },
  footer: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: N.ink,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  footerCount: { fontSize: 14, color: N.inkFaint, fontWeight: '500' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#dc2626',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  deleteBtnText: { fontSize: 14, color: '#fff', fontWeight: '600' },
});
