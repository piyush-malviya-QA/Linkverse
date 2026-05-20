import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getLinks, deleteLinks, updateLink } from '../utils/db';
import { Alert, FlatList, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link as LinkType } from '../interfaces/interfaces';
import { N, letterColor } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import NavBar from '../components/NavBar';
import NavIconButton from '../components/NavIconButton';
import AlertBanner from '../components/AlertBanner';

export default function DeadLinks() {
  const [links, setLinks] = useState<LinkType[]>([]);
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

  const handleDeleteLink = (id: string) => {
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
              await deleteLinks([id]);
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert('Error', 'Failed to delete link');
            }
          },
        },
      ]
    );
  };

  const handleArchiveLink = (id: string) => {
    Alert.alert(
      'Archive Link',
      'Archive this broken link? It will be hidden from dead links.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          onPress: async () => {
            try {
              await updateLink(id, { ignored: true });
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert('Error', 'Failed to archive link');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAll = () => {
    Alert.alert(
      'Delete All Dead Links',
      `Delete ${links.length} dead link${links.length > 1 ? 's' : ''}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLinks(links.map(l => l.id));
              setLinks([]);
            } catch {
              Alert.alert('Error', 'Failed to delete links');
            }
          },
        },
      ]
    );
  };

  if (links.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
        <NavBar
          title="Dead Links"
          onBack={() => router.back()}
          rightActions={<NavIconButton icon="ellipsis-horizontal" color={N.muted} />}
        />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={{ fontSize: 48, marginBottom: 12 }}>🎉</Text>
          <Text style={{ fontSize: 20, fontWeight: '600', color: N.ink, marginBottom: 6 }}>
            No dead links
          </Text>
          <Text style={{ fontSize: 15, color: N.muted, textAlign: 'center' }}>
            All your saved links are healthy.
          </Text>

          <View
            style={{
              marginTop: 24,
              width: '100%',
              backgroundColor: N.blueSoft,
              borderRadius: 10,
              padding: 14,
              borderWidth: 1,
              borderColor: N.line,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: N.blue, marginBottom: 4, marginTop: 8 }}>
              How dead links are detected
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 20, color: N.blue }}>
              Any link that is found dead is moved here. Links older than 7 days are rechecked
              automatically. A link is marked dead when the server returns 404 (Not Found),
              410 (Gone), a 5xx error, or the connection times out.
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: N.blue, marginBottom: 4, marginTop: 8 }}>
              What you can do
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 20, color: N.blue }}>
              Tap any link to view its detail page, where you&apos;ll find a{' '}
              <Text style={{ fontWeight: '700', color: N.blue }}>View archived version</Text> button that opens
              the page from web.archive.org — the Internet Archive&apos;s Wayback Machine, if Available.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const renderItem = ({ item }: { item: LinkType }) => {
    const colors = letterColor(item.domain || '');
    return (
      <View>
        <TouchableOpacity
          onPress={() => router.push(`/links/${item.id}`)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: N.line,
            backgroundColor: N.canvas,
          }}
        >
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.fg }}>
              {(item.domain || '?').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: N.text }}>
              {item.title || item.url}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, color: N.red, fontFamily: 'monospace', marginTop: 2 }}>
              {item.url}
            </Text>
          </View>
        </TouchableOpacity>
        <View
          style={{
            flexDirection: 'row',
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: N.line,
            backgroundColor: N.canvas,
          }}
        >
          <TouchableOpacity onPress={() => router.push(`/links/${item.id}`)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: N.accent, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: '#C8CEEC', backgroundColor: N.accentSoft }}>Fix URL</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleArchiveLink(item.id)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: N.text2, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: N.line2, backgroundColor: N.canvas }}>Archive</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDeleteLink(item.id)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: N.red, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: N.redSoft, backgroundColor: N.canvas }}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <NavBar
        title="Dead Links"
        onBack={() => router.back()}
        rightActions={<NavIconButton icon="ellipsis-horizontal" color={N.muted} />}
      />
      <AlertBanner
        message={`${links.length} broken URL${links.length === 1 ? '' : 's'} detected. These links may be temporarily down or permanently moved.`}
      />
      <Text style={{ paddingHorizontal: 16, paddingVertical: 10, fontSize: 12, color: N.muted, fontFamily: 'monospace' }}>
        Found {links.length} · Last checked 2 hours ago
      </Text>
      <FlatList
        data={links}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
      />
      <View style={{ margin: 16, backgroundColor: N.panel, borderRadius: 12, padding: 12, alignItems: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: N.text, marginBottom: 4 }}>Bulk actions</Text>
        <Text style={{ fontSize: 12, color: N.muted, marginBottom: 10 }}>Long-press any row to select multiple links</Text>
        <TouchableOpacity
          onPress={handleDeleteAll}
          activeOpacity={0.7}
          style={{ height: 36, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: N.line2, backgroundColor: N.canvas, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, color: N.red, fontWeight: '500' }}>Delete all {links.length} dead links</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
