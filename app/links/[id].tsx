import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { getLinkById, updateLink, deleteLink, getCollectionById } from '../../utils/db';
import { useResponsiveSize } from '../../utils/responsive';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType, Collection } from '../../interfaces/interfaces';
import { N } from '../../constants/theme';
import { getSavedAtLabel } from '../../components/LinkCard';
import { advanceInterval, handleMarkRead, handleSkipResurface } from '../../utils/resurfaceEngine';
import { cancelLinkReminder, rescheduleOnIntervalAdvance } from '../../utils/notificationScheduler';
import { Button } from '../../components/Button';
import { retryLinkAnalysis } from '../../utils/retryAnalysis';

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
  const [collection, setCollection] = useState<Collection | null>(null);
  const [loading, setLoading] = useState(true);
  const [descExpanded, setDescExpanded] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const { insets, scale } = useResponsiveSize();

  const toggleDesc = () => {
    setDescExpanded(v => !v);
  };

  const fetchLink = useCallback(async () => {
    try {
      const found = await getLinkById(id as string);
      setLink(found);
      if (found?.collectionId) {
        const col = await getCollectionById(found.collectionId);
        setCollection(col);
      } else {
        setCollection(null);
      }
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

  const handleToggleIgnore = async () => {
    if (!link) return;
    try {
      await persistUpdate({ ignored: !link.ignored });
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };

  const handleMarkAsRead = async () => {
    if (!link) return;
    try {
      const changes = handleMarkRead(link);
      await updateLink(link.id, changes);
      setLink(prev => prev ? { ...prev, ...changes } : prev);

      const current = link as LinkType;
      const { nextAt } = advanceInterval(current);
      if (nextAt && current.resurfaceEnabled && !current.skipResurface) {
        const updated = { ...current, ...changes, nextResurfaceAt: undefined };
        const notifId = await rescheduleOnIntervalAdvance(updated, nextAt);
        if (notifId) {
          await updateLink(current.id, { notificationId: notifId });
          setLink(prev => prev ? { ...prev, notificationId: notifId } : prev);
        }
      } else {
        await cancelLinkReminder(current);
        await updateLink(current.id, { notificationId: undefined });
        setLink(prev => prev ? { ...prev, notificationId: undefined } : prev);
      }
    } catch {
      Alert.alert('Error', 'Failed to update');
    }
  };

  const handleSkipResurfaceAction = async () => {
    if (!link) return;
    try {
      const changes = handleSkipResurface(link);
      await updateLink(link.id, changes);
      setLink(prev => prev ? { ...prev, ...changes } : prev);

      await cancelLinkReminder(link as LinkType);
      await updateLink(link.id, { notificationId: undefined } as any);
      setLink(prev => prev ? { ...prev, notificationId: undefined } : prev);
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
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) return;
      const fileUri = `${FileSystem.cacheDirectory}share.txt`;
      await FileSystem.writeAsStringAsync(fileUri, `${link.title}\n${link.url}`);
      await Sharing.shareAsync(fileUri, { mimeType: 'text/plain', dialogTitle: link.title });
    } catch { /* silent */ }
  };

  const handleOpen = () => {
    if (link?.url) Linking.openURL(link.url);
  };

  const handleRetryAnalysis = async () => {
    if (!link) return;
    setRetrying(true);
    try {
      const result = await retryLinkAnalysis(link.id);
      if (result.success) {
        setLink(prev => prev ? { ...prev, ...result.updatedFields } : prev);
        Alert.alert('Success', 'Link preview has been refreshed');
      } else {
        Alert.alert('Error', result.error || 'Failed to refresh preview');
      }
    } catch {
      Alert.alert('Error', 'Failed to refresh preview');
    } finally {
      setRetrying(false);
    }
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
          <Button label="Go Back" variant="secondary" onPress={() => router.back()} />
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
  const isFallback = !link.title || link.title === 'Link';
  const displayTitle = isFallback ? link.url : link.title;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Sticky header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={22} color={N.inkMuted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 60 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        {/* Cover */}
        {isFallback ? (
          <View style={[styles.cover, { height: scale(180), backgroundColor: N.panel }]} />
        ) : hasImage ? (
          <Image source={{ uri: link.image! }} style={[styles.cover, { height: scale(180) }]} resizeMode="cover" />
        ) : (
          <LinearGradient colors={[N.tagBlue, N.tagPurple]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cover, { height: scale(180) }]} />
        )}

        {/* Large emoji favicon — hidden when thumbnail image is present or fallback */}
        {!hasImage && !isFallback && (
          <View style={[styles.emojiWrap, { width: scale(72), height: scale(72) }]}>
            <Text style={styles.emojiLarge}>
              {!isFaviconUrl ? (link.favicon || '🔗') : '🔗'}
            </Text>
          </View>
        )}

        <View style={styles.body}>
          {/* Title */}
          <Text style={[styles.title, isFallback && styles.titleFallback]} numberOfLines={3}>
            {displayTitle}
          </Text>

          {/* Properties */}
          <View style={styles.props}>
            <PropertyRow icon="link-outline" label="URL">
              <Pressable onPress={handleOpen}>
                <Text style={styles.urlText} numberOfLines={2}>
                  {link.url.length > 60 ? link.url.slice(0, 60) + '…' : link.url}
                </Text>
              </Pressable>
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

            {collection && (
              <PropertyRow icon="folder-outline" label="Collection">
                <View style={[styles.collectionPill, { backgroundColor: collection.color || N.rule }]}>
                  <Text style={styles.collectionPillText}>{collection.name}</Text>
                </View>
              </PropertyRow>
            )}

            <PropertyRow icon="pulse-outline" label="Health">
              <View style={styles.healthRow}>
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
                {link.ignored && (
                  <View style={styles.ignoredBadge}>
                    <Text style={styles.ignoredText}>Ignored</Text>
                  </View>
                )}
              </View>
            </PropertyRow>

            {link.status === 'dead' && (
              <PropertyRow icon="file-tray-outline" label="Wayback">
                <Button label="Wayback Machine" variant="tertiary" onPress={() => Linking.openURL(`https://web.archive.org/web/*/${link.url}`)} />
              </PropertyRow>
            )}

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
          {link.description && !isFallback ? (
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
              {link.description.split('\n').length > 5 && (
                <Button label={descExpanded ? 'Show Less' : 'Show More'} variant="secondary" onPress={toggleDesc} />
              )}
            </>
          ) : null}

          {/* "Open original" callout */}
          <View style={styles.callout}>
            <Text style={styles.calloutEmoji}>💡</Text>
            <Text style={styles.calloutText}>Open the original link to read/view.</Text>
            <Button label="Open" variant="primary" onPress={handleOpen} />
          </View>

          {/* Action icon rows */}
          <View style={styles.actionGrid}>
            <View style={styles.actionRow}>
              <Pressable onPress={handleMarkAsRead} style={styles.actionIcon}>
                <Ionicons name="checkmark-circle" size={22} color={link.readAt ? N.success : N.ink} />
                <Text style={styles.actionLabel}>Done</Text>
              </Pressable>
              <Pressable onPress={handleSkipResurfaceAction} style={styles.actionIcon}>
                <Ionicons
                  name={link.skipResurface ? 'notifications-off' : 'notifications-off-outline'}
                  size={22}
                  color={link.skipResurface ? N.warning : N.ink}
                />
                <Text style={styles.actionLabel}>Mute</Text>
              </Pressable>
              <Pressable onPress={handleTogglePin} style={styles.actionIcon}>
                <Ionicons
                  name={link.pinned ? 'star' : 'star-outline'}
                  size={22}
                  color={link.pinned ? N.pinYellowText : N.ink}
                />
                <Text style={styles.actionLabel}>Pin</Text>
              </Pressable>
              <Pressable onPress={handleCopy} style={styles.actionIcon}>
                <Ionicons name="copy-outline" size={22} color={N.ink} />
                <Text style={styles.actionLabel}>Copy</Text>
              </Pressable>
            </View>
            <View style={styles.actionRow}>
              <Pressable onPress={handleShare} style={styles.actionIcon}>
                <Ionicons name="share-outline" size={22} color={N.ink} />
                <Text style={styles.actionLabel}>Share</Text>
              </Pressable>
              <Pressable onPress={handleToggleArchive} style={styles.actionIcon}>
                <Ionicons
                  name={isArchived ? 'arrow-undo-outline' : 'archive-outline'}
                  size={22}
                  color={N.ink}
                />
                <Text style={styles.actionLabel}>{isArchived ? 'Unarchive' : 'Archive'}</Text>
              </Pressable>
              <Pressable onPress={handleToggleIgnore} style={styles.actionIcon}>
                <Ionicons
                  name={link.ignored ? 'eye-off' : 'eye-outline'}
                  size={22}
                  color={link.ignored ? N.warning : N.ink}
                />
                <Text style={styles.actionLabel}>{link.ignored ? 'Unignore' : 'Ignore'}</Text>
              </Pressable>
              <Pressable onPress={handleDelete} style={styles.actionIcon}>
                <Ionicons name="trash-outline" size={22} color={N.danger} />
                <Text style={[styles.actionLabel, { color: N.danger }]}>Delete</Text>
              </Pressable>
            </View>
          </View>

          {/* Retry Analysis — temporary button */}
          <View style={styles.retrySection}>
            <Pressable
              onPress={handleRetryAnalysis}
              disabled={retrying}
              style={[styles.retryButton, retrying && styles.retryButtonDisabled]}
            >
              {retrying ? (
                <ActivityIndicator size="small" color={N.inkMuted} />
              ) : (
                <Ionicons name="refresh-outline" size={18} color={N.accent} />
              )}
              <Text style={[styles.retryLabel, retrying && styles.retryLabelDisabled]}>
                {retrying ? 'Refreshing preview…' : 'Refresh Preview'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 18, color: N.inkMuted },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
    backgroundColor: N.bg,
  },
  headerBack: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', gap: 0 },
  headerBtn: { padding: 6, borderRadius: 4 },

  // Scroll content
  scrollContent: {},

  // Cover
  cover: {
    borderRadius: 0,
    marginBottom: 10,
  },

  // Emoji
  emojiWrap: {
    marginTop: -38,
    marginLeft: 20,
    marginBottom: 14,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#faf9f7',
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  emojiLarge: { fontSize: 56, lineHeight: 58 },

  // Body
  body: { paddingHorizontal: 16 },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: N.ink,
    letterSpacing: -0.3,
    lineHeight: 30,
    marginBottom: 0,
  },
  titleFallback: {
    fontSize: 14,
    color: N.accent,
    fontWeight: '500',
    lineHeight: 20,
  },

  // Properties
  props: { marginBottom: 10 },
  propRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6, minHeight: 30 },
  propLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 88,
    flexShrink: 0,
    gap: 6,
    paddingTop: 4,
    paddingRight: 8,
  },
  propLabel: { fontSize: 13, color: N.inkMuted, fontWeight: '500' },
  propValue: { flex: 1, minWidth: 0, paddingTop: 4 },
  propValueText: { fontSize: 15, color: N.ink },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  faviconIcon: { width: 14, height: 14, borderRadius: 3 },
  urlText: { fontSize: 14, color: N.accent, fontWeight: '500' },

  // Tags in property
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { backgroundColor: '#d3e5ef', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.06)' },
  tagText: { fontSize: 12, color: '#183347', fontWeight: '600' },

  // Collection
  collectionPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.08)' },
  collectionPillText: { fontSize: 12, color: '#ffffff', fontWeight: '600' },

  // Status badge
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  statusInbox: { backgroundColor: '#dbeddb' },
  statusArchived: { backgroundColor: '#faf9f7' },
  statusText: { fontSize: 13, fontWeight: '600' },
  statusInboxText: { color: '#1c3a1c' },
  statusArchivedText: { color: '#767468' },

  // Health badge
  healthAlive: { backgroundColor: '#dbeddb' },
  healthDead: { backgroundColor: '#fef2f2' },
  healthUnknown: { backgroundColor: N.bg },
  healthAliveText: { color: '#1c3a1c' },
  healthDeadText: { color: '#dc2626' },
  healthUnknownText: { color: N.inkMuted },
  healthRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ignoredBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ignoredText: { fontSize: 13, color: '#92400e', fontWeight: '600' },

  // Divider
  divider: { height: 1, backgroundColor: N.rule, marginVertical: 12 },

  // Section label / body
  sectionLabel: {
    fontSize: 12,
    color: N.inkFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  bodyText: { fontSize: 15, lineHeight: 23, color: N.ink },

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
  bullet: { fontSize: 15, lineHeight: 23, color: N.inkMuted, marginRight: 8, minWidth: 14 },
  listContent: { flex: 1 },
  paragraphGap: { height: 8 },
  bold: { fontWeight: '700', color: N.ink },
  italic: { fontStyle: 'italic', color: N.ink },
  inlineLink: { color: N.accent, fontWeight: '500' },

  // Callout
  callout: {
    backgroundColor: '#faf9f7',
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: N.rule,
  },
  calloutEmoji: { fontSize: 20 },
  calloutText: { flex: 1, fontSize: 14, color: N.ink },

  // Action icon rows
  actionGrid: {
    marginBottom: 10,
    marginHorizontal: 4,
    gap: 6,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#faf9f7',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  actionIcon: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  actionLabel: {
    fontSize: 10,
    color: N.inkMuted,
    textAlign: 'center',
  },

  // Retry section
  retrySection: {
    marginHorizontal: 4,
    marginTop: 12,
    marginBottom: 8,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: N.accent,
    backgroundColor: 'transparent',
  },
  retryButtonDisabled: {
    borderColor: N.inkMuted,
    opacity: 0.5,
  },
  retryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: N.accent,
  },
  retryLabelDisabled: {
    color: N.inkMuted,
  },
});
