import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { getLinkById, updateLink, deleteLink } from '../../utils/db';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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

// ─── Inline rich-text renderer ──────────────────────────────────────────────
// Supports: **bold**, _italic_, and bare URLs (auto-linked)
function InlineText({ text }: { text: string }) {
  // Split on bold, italic, and URLs
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_|https?:\/\/[^\s)]+)/g);
  return (
    <Text style={styles.bodyText}>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <Text key={i} style={styles.bold}>{part.slice(2, -2)}</Text>;
        }
        if (part.startsWith('_') && part.endsWith('_')) {
          return <Text key={i} style={styles.italic}>{part.slice(1, -1)}</Text>;
        }
        if (/^https?:\/\//.test(part)) {
          return (
            <Text key={i} style={styles.inlineLink} onPress={() => Linking.openURL(part)}>
              {part}
            </Text>
          );
        }
        return <Text key={i}>{part}</Text>;
      })}
    </Text>
  );
}

function FormattedDescription({ text }: { text: string }) {
  // Collapse runs of blank lines to a single blank
  const lines = text.split('\n').reduce<string[]>((acc, line) => {
    if (line.trim() === '' && acc.length > 0 && acc[acc.length - 1].trim() === '') return acc;
    acc.push(line);
    return acc;
  }, []);

  return (
    <View style={styles.descBlock}>
      {lines.map((line, i) => {
        const bulletMatch = line.match(/^(\s*)([-•*])\s+(.*)/);
        const numberedMatch = line.match(/^(\s*)(\d+)\.\s+(.*)/);

        if (bulletMatch) {
          const indent = Math.floor(bulletMatch[1].length / 2);
          return (
            <View key={i} style={[styles.listRow, { marginLeft: indent * 12 }]}>
              <Text style={styles.bullet}>•</Text>
              <View style={styles.listContent}><InlineText text={bulletMatch[3]} /></View>
            </View>
          );
        }

        if (numberedMatch) {
          const indent = Math.floor(numberedMatch[1].length / 2);
          return (
            <View key={i} style={[styles.listRow, { marginLeft: indent * 12 }]}>
              <Text style={styles.bullet}>{numberedMatch[2]}.</Text>
              <View style={styles.listContent}><InlineText text={numberedMatch[3]} /></View>
            </View>
          );
        }

        if (line.trim() === '') {
          return <View key={i} style={styles.paragraphGap} />;
        }
        return <InlineText key={i} text={line} />;
      })}
    </View>
  );
}
// ────────────────────────────────────────────────────────────────────────────

export default function LinkDetails() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [link, setLink] = useState<LinkType | null>(null);
  const [loading, setLoading] = useState(true);
  const [descExpanded, setDescExpanded] = useState(false);
  const chevronAnim = useRef(new Animated.Value(0)).current;

  const toggleDesc = () => {
    const toValue = descExpanded ? 0 : 1;
    setDescExpanded(v => !v);
    Animated.spring(chevronAnim, {
      toValue,
      useNativeDriver: true,
      tension: 120,
      friction: 8,
    }).start();
  };

  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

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

        <View style={styles.divider} />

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

            {link.author ? (
              <PropertyRow icon="person-outline" label="Author">
                <Text style={styles.propValueText}>{link.author}</Text>
              </PropertyRow>
            ) : null}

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

            <PropertyRow icon="pulse-outline" label="Health">
              <View style={[
                styles.statusBadge,
                link.status === 'ok' ? styles.healthAlive :
                link.status === 'dead' ? styles.healthDead : styles.healthUnknown,
              ]}>
                <Text style={[
                  styles.statusText,
                  link.status === 'ok' ? styles.healthAliveText :
                  link.status === 'dead' ? styles.healthDeadText : styles.healthUnknownText,
                ]}>
                  {link.status === 'ok' ? 'Alive' : link.status === 'dead' ? 'Dead' : 'Unknown'}
                </Text>
              </View>
            </PropertyRow>

            {link.lastCheckedAt ? (
              <PropertyRow icon="checkmark-circle-outline" label="Checked">
                <Text style={styles.propValueText}>
                  {new Date(link.lastCheckedAt).toLocaleString(undefined, {
                    month: 'short', day: 'numeric', year: 'numeric',
                    hour: '2-digit', minute: '2-digit',
                  })}
                </Text>
              </PropertyRow>
            ) : null}
          </View>

          {/* Description */}
          {link.description ? (
            <>
              <Text style={styles.sectionLabel}>Description</Text>
              <View>
                <View style={descExpanded ? undefined : styles.descCollapsed} pointerEvents={descExpanded ? 'auto' : 'none'}>
                  <FormattedDescription text={link.description} />
                </View>
                {!descExpanded && (
                  <View style={styles.descFade} pointerEvents="none" />
                )}
              </View>
              <TouchableOpacity onPress={toggleDesc} style={styles.showMoreBtn} activeOpacity={0.7}>
                <Animated.View style={{ transform: [{ rotate: chevronRotate }] }}>
                  <Ionicons name="chevron-down" size={12} color={N.accent} />
                </Animated.View>
                <Text style={styles.showMoreText}>{descExpanded ? 'Show less' : 'Show more'}</Text>
              </TouchableOpacity>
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

          <View style={styles.divider} />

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
    height: 180,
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
  body: { paddingHorizontal: 14 },
  title: {
    fontSize: 26,
    fontWeight: '600',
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

  // Health badge
  healthAlive: { backgroundColor: N.tagGreen },
  healthDead: { backgroundColor: '#fde8e8' },
  healthUnknown: { backgroundColor: N.panel },
  healthAliveText: { color: N.tagGreenText },
  healthDeadText: { color: '#c0392b' },
  healthUnknownText: { color: N.inkMuted },

  // Divider
  divider: { height: 1, backgroundColor: N.rule, marginVertical: 10 },

  // Section label / body
  sectionLabel: {
    fontSize: 13,
    color: N.inkFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  bodyText: { fontSize: 16, lineHeight: 24, color: N.ink },

  // Formatted description
  descBlock: { marginBottom: 4 },
  descCollapsed: { maxHeight: 120, overflow: 'hidden' },
  descFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: 'transparent',
  },
  listRow: { flexDirection: 'row', alignItems: 'flex-start' },
  bullet: { fontSize: 16, lineHeight: 24, color: N.inkMuted, marginRight: 6, minWidth: 14 },
  listContent: { flex: 1 },
  paragraphGap: { height: 6 },
  bold: { fontWeight: '700', color: N.ink },
  italic: { fontStyle: 'italic', color: N.ink },
  inlineLink: { color: N.accent, textDecorationLine: 'underline' },

  showMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
    backgroundColor: N.accentSoft,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c5dcf5',
  },
  showMoreText: { fontSize: 13, color: N.accent, fontWeight: '600', letterSpacing: 0.1 },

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
