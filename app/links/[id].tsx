import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { getLinkById, updateLink, deleteLink } from '../../utils/db';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType } from '../../interfaces/interfaces';
import { N } from '../../constants/theme';
import { getSavedAtLabel } from '../../components/LinkCard';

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
      const found = await getLinkById(id as string);
      setLink(found);
    } catch {
      Alert.alert('Error', 'Could not load link details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchLink(); }, [fetchLink]);

  const persistUpdate = async (changes: Partial<LinkType>) => {
    if (!link) return;
    await updateLink(link.id, changes);
    setLink(prev => prev ? { ...prev, ...changes } : prev);
  };

  const handleTogglePin = async () => {
    if (!link) return;
    try {
      await persistUpdate({ pinned: !link.pinned });
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };

  const handleToggleArchive = async () => {
    if (!link) return;
    try {
      const nextState: LinkType['state'] = link.state === 'archived' ? 'unread' : 'archived';
      await persistUpdate({ state: nextState });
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
            await deleteLink(id as string);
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
  const hasImage = !!link.image;
  const savedAt = getSavedAtLabel(link.createdAt);
  const isArchived = link.state === 'archived';
  const platformLabel = link.platform || link.domain;
  const faviconServiceUri = `https://www.google.com/s2/favicons?domain=${link.domain}&sz=32`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Sticky header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
          <Text style={styles.headerBackText}>Linkverse</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Cover */}
        {hasImage ? (
          <Image source={{ uri: link.image! }} style={styles.cover} resizeMode="cover" />
        ) : (
          <LinearGradient colors={[N.tagBlue, N.tagPurple]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cover} />
        )}

        {/* Large emoji favicon — hidden when thumbnail image is present */}
        {!hasImage && (
          <View style={styles.emojiWrap}>
            <Text style={styles.emojiLarge}>
              {!isFaviconUrl ? (link.favicon || '🔗') : '🔗'}
            </Text>
          </View>
        )}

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

            <PropertyRow icon="globe-outline" label={link.platform ? 'Platform' : 'Domain'}>
              <View style={styles.platformRow}>
                <Image source={{ uri: faviconServiceUri }} style={styles.faviconIcon} />
                <Text style={styles.propValueText}>{platformLabel}</Text>
              </View>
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

          {/* Action icon row */}
          <View style={styles.actionRow}>
            <TouchableOpacity onPress={handleTogglePin} style={styles.actionIcon}>
              <Ionicons
                name={link.pinned ? 'star' : 'star-outline'}
                size={22}
                color={link.pinned ? N.pinYellowText : N.inkMuted}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleCopy} style={styles.actionIcon}>
              <Ionicons name="copy-outline" size={22} color={N.inkMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleShare} style={styles.actionIcon}>
              <Ionicons name="share-outline" size={22} color={N.inkMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleToggleArchive} style={styles.actionIcon}>
              <Ionicons
                name={isArchived ? 'arrow-undo-outline' : 'archive-outline'}
                size={22}
                color={N.inkMuted}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDelete} style={styles.actionIcon}>
              <Ionicons name="trash-outline" size={22} color={N.danger} />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.bg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 18, color: N.inkMuted },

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
  headerBackText: { fontSize: 16, color: N.inkMuted, fontWeight: '500' },
  headerActions: { flexDirection: 'row', gap: 0 },
  headerBtn: { padding: 6, borderRadius: 4 },

  // Back button (error state)
  backBtn: { marginTop: 16, padding: 10 },
  backBtnText: { fontSize: 17, color: N.accent },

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
  emojiLarge: { fontSize: 62, lineHeight: 64 },

  // Body
  body: { paddingHorizontal: 24 },
  title: {
    fontSize: 36,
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
  propLabel: { fontSize: 14, color: N.inkMuted },
  propValue: { flex: 1, minWidth: 0, paddingTop: 4 },
  propValueText: { fontSize: 16, color: N.ink },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  faviconIcon: { width: 14, height: 14, borderRadius: 2 },
  urlText: { fontSize: 16, color: N.accent, textDecorationLine: 'underline' },

  // Tags in property
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tagChip: { backgroundColor: N.tagBlue, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  tagText: { fontSize: 13, color: N.tagBlueText, fontWeight: '500' },

  // Status badge
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 3 },
  statusInbox: { backgroundColor: N.tagGreen },
  statusArchived: { backgroundColor: N.panel },
  statusText: { fontSize: 14, fontWeight: '500' },
  statusInboxText: { color: N.tagGreenText },
  statusArchivedText: { color: N.inkMuted },

  // Divider
  divider: { height: 1, backgroundColor: N.rule, marginVertical: 16 },

  // Section label / body
  sectionLabel: {
    fontSize: 13,
    color: N.inkFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  bodyText: { fontSize: 18, lineHeight: 24, color: N.ink, marginBottom: 20 },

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
  calloutEmoji: { fontSize: 22 },
  calloutText: { flex: 1, fontSize: 16, color: N.ink },
  calloutBtn: {
    backgroundColor: N.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  calloutBtnText: { color: N.bg, fontSize: 14, fontWeight: '600' },

  // Action icon row
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 40,
  },
  actionIcon: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
});
