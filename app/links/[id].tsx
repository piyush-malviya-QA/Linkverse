import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType } from '../../interfaces/interfaces';
import { N } from '../../constants/theme';
import { getSavedAtLabel } from '../../components/LinkCard';

const FILE_URI = FileSystem.documentDirectory + 'links.json';

function PropertyRow({
  icon,
  label,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.propRow}>
      <View style={styles.propLabelCol}>
        <Ionicons name={icon} size={13} color={N.inkMuted} />
        <Text style={styles.propLabel}>{label}</Text>
      </View>
      <View style={styles.propValue}>{children}</View>
    </View>
  );
}

export default function LinkDetails() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [link, setLink] = useState<LinkType | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchLink = useCallback(async () => {
    try {
      const fileInfo = await FileSystem.getInfoAsync(FILE_URI);
      if (!fileInfo.exists) { setLink(null); return; }
      const content = await FileSystem.readAsStringAsync(FILE_URI);
      const links: LinkType[] = JSON.parse(content);
      setLink(links.find(l => l.id === id) || null);
    } catch {
      Alert.alert('Error', 'Could not load link details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchLink(); }, [fetchLink]);

  const persistUpdate = async (updated: LinkType) => {
    const content = await FileSystem.readAsStringAsync(FILE_URI);
    const links: LinkType[] = JSON.parse(content);
    const next = links.map(l => (l.id === updated.id ? updated : l));
    await FileSystem.writeAsStringAsync(FILE_URI, JSON.stringify(next));
    setLink(updated);
  };

  const handleTogglePin = async () => {
    if (!link) return;
    try {
      await persistUpdate({ ...link, pinned: !link.pinned });
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };

  const handleToggleArchive = async () => {
    if (!link) return;
    try {
      const next = { ...link, state: link.state === 'archived' ? 'unread' : 'archived' } as LinkType;
      await persistUpdate(next);
      router.back();
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };

  const handleDelete = async () => {
    Alert.alert('Delete Link', 'Are you sure you want to delete this link?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const content = await FileSystem.readAsStringAsync(FILE_URI);
            const links: LinkType[] = JSON.parse(content);
            await FileSystem.writeAsStringAsync(
              FILE_URI,
              JSON.stringify(links.filter(l => l.id !== id))
            );
            router.back();
          } catch {
            Alert.alert('Error', 'Failed to delete link');
          }
        },
      },
    ]);
  };

  const handleCopy = async () => {
    if (link?.url) await Clipboard.setStringAsync(link.url);
  };

  const handleShare = async () => {
    if (!link) return;
    try {
      await Share.share({ message: `${link.title}\n${link.url}`, title: link.title });
    } catch { /* silent */ }
  };

  const handleOpen = () => {
    if (link?.url) Linking.openURL(link.url);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!link) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>Link not found</Text>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isFaviconUrl = link.favicon?.startsWith('http');
  const savedAt = getSavedAtLabel(link.createdAt);
  const isArchived = link.state === 'archived';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Sticky header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
          <Text style={styles.headerBackText}>Linkverse</Text>
        </TouchableOpacity>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleTogglePin} style={styles.headerBtn}>
            <Ionicons
              name={link.pinned ? 'star' : 'star-outline'}
              size={18}
              color={link.pinned ? N.pinYellowText : N.inkMuted}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleShare} style={styles.headerBtn}>
            <Ionicons name="share-outline" size={18} color={N.inkMuted} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Cover gradient */}
        <LinearGradient colors={[N.tagBlue, N.tagPurple]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cover} />

        {/* Large emoji favicon */}
        <View style={styles.emojiWrap}>
          <Text style={styles.emojiLarge}>
            {!isFaviconUrl ? (link.favicon || '🔗') : '🔗'}
          </Text>
        </View>

        <View style={styles.body}>
          {/* Title */}
          <Text style={styles.title}>{link.title}</Text>

          {/* Properties */}
          <View style={styles.props}>
            <PropertyRow icon="link-outline" label="URL">
              <TouchableOpacity onPress={handleOpen}>
                <Text style={styles.urlText} numberOfLines={2}>
                  {link.url.length > 60 ? link.url.slice(0, 60) + '…' : link.url}
                </Text>
              </TouchableOpacity>
            </PropertyRow>

            <PropertyRow icon="globe-outline" label="Domain">
              <Text style={styles.propValueText}>{link.domain}</Text>
            </PropertyRow>

            <PropertyRow icon="time-outline" label="Saved">
              <Text style={styles.propValueText}>{savedAt}</Text>
            </PropertyRow>

            {link.tags && link.tags.length > 0 && (
              <PropertyRow icon="pricetag-outline" label="Tags">
                <View style={styles.tagsRow}>
                  {link.tags.map(tag => (
                    <View key={tag} style={styles.tagChip}>
                      <Text style={styles.tagText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              </PropertyRow>
            )}

            <PropertyRow icon="archive-outline" label="Status">
              <View style={[styles.statusBadge, isArchived ? styles.statusArchived : styles.statusInbox]}>
                <Text style={[styles.statusText, isArchived ? styles.statusArchivedText : styles.statusInboxText]}>
                  {isArchived ? 'Archived' : 'Inbox'}
                </Text>
              </View>
            </PropertyRow>
          </View>

          <View style={styles.divider} />

          {/* Description */}
          {link.description ? (
            <>
              <Text style={styles.sectionLabel}>Description</Text>
              <Text style={styles.bodyText}>{link.description}</Text>
            </>
          ) : null}

          {/* "Open original" callout */}
          <View style={styles.callout}>
            <Text style={styles.calloutEmoji}>💡</Text>
            <Text style={styles.calloutText}>Open the original to read the full article.</Text>
            <TouchableOpacity onPress={handleOpen} style={styles.calloutBtn}>
              <Text style={styles.calloutBtnText}>Open</Text>
              <Ionicons name="open-outline" size={11} color={N.bg} />
            </TouchableOpacity>
          </View>

          {/* Action list */}
          <View style={styles.actionList}>
            {[
              { icon: 'copy-outline' as const, label: 'Copy link', onPress: handleCopy },
              { icon: 'share-outline' as const, label: 'Share', onPress: handleShare },
              {
                icon: isArchived ? ('arrow-undo-outline' as const) : ('archive-outline' as const),
                label: isArchived ? 'Move to inbox' : 'Archive',
                onPress: handleToggleArchive,
              },
              { icon: 'trash-outline' as const, label: 'Delete', onPress: handleDelete, danger: true },
            ].map((action, i, arr) => (
              <TouchableOpacity
                key={action.label}
                onPress={action.onPress}
                style={[styles.actionItem, i < arr.length - 1 && styles.actionItemBorder]}
              >
                <Ionicons
                  name={action.icon}
                  size={14}
                  color={action.danger ? N.danger : N.inkMuted}
                />
                <Text style={[styles.actionLabel, action.danger && styles.actionLabelDanger]}>
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.bg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 15, color: N.inkMuted },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
    backgroundColor: N.bg,
  },
  headerBack: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, borderRadius: 4 },
  headerBackText: { fontSize: 13, color: N.inkMuted, fontWeight: '500' },
  headerActions: { flexDirection: 'row', gap: 0 },
  headerBtn: { padding: 6, borderRadius: 4 },

  // Back button (error state)
  backBtn: { marginTop: 16, padding: 10 },
  backBtnText: { fontSize: 14, color: N.accent },

  // Scroll content
  scrollContent: { paddingBottom: 60 },

  // Cover
  cover: {
    height: 100,
  },

  // Emoji
  emojiWrap: {
    width: 70,
    height: 70,
    marginTop: -38,
    marginLeft: 24,
    marginBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiLarge: { fontSize: 52, lineHeight: 64 },

  // Body
  body: { paddingHorizontal: 24 },
  title: {
    fontSize: 30,
    fontWeight: '700',
    color: N.ink,
    letterSpacing: -0.5,
    lineHeight: 36,
    marginBottom: 16,
  },

  // Properties
  props: { marginBottom: 20 },
  propRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 4, minHeight: 28 },
  propLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 90,
    flexShrink: 0,
    gap: 6,
    paddingTop: 5,
    paddingRight: 4,
  },
  propLabel: { fontSize: 12, color: N.inkMuted },
  propValue: { flex: 1, minWidth: 0, paddingTop: 4 },
  propValueText: { fontSize: 13, color: N.ink },
  urlText: { fontSize: 13, color: N.accent, textDecorationLine: 'underline' },

  // Tags in property
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tagChip: { backgroundColor: N.tagBlue, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  tagText: { fontSize: 11, color: N.tagBlueText, fontWeight: '500' },

  // Status badge
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 3 },
  statusInbox: { backgroundColor: N.tagGreen },
  statusArchived: { backgroundColor: N.panel },
  statusText: { fontSize: 12, fontWeight: '500' },
  statusInboxText: { color: N.tagGreenText },
  statusArchivedText: { color: N.inkMuted },

  // Divider
  divider: { height: 1, backgroundColor: N.rule, marginVertical: 16 },

  // Section label / body
  sectionLabel: {
    fontSize: 11,
    color: N.inkFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  bodyText: { fontSize: 15, lineHeight: 24, color: N.ink, marginBottom: 20 },

  // Callout
  callout: {
    backgroundColor: N.panel,
    borderRadius: 6,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  calloutEmoji: { fontSize: 18 },
  calloutText: { flex: 1, fontSize: 13, color: N.ink },
  calloutBtn: {
    backgroundColor: N.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  calloutBtnText: { color: N.bg, fontSize: 12, fontWeight: '600' },

  // Action list
  actionList: {
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 40,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: N.bg,
  },
  actionItemBorder: { borderBottomWidth: 1, borderBottomColor: N.rule },
  actionLabel: { fontSize: 13, color: N.ink, fontWeight: '500' },
  actionLabelDanger: { color: N.danger },
});
