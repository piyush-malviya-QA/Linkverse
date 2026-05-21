import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { getLinkById, updateLink, deleteLink, getCollectionById } from '../../utils/db';
import { useResponsiveSize } from '../../utils/responsive';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType, Collection } from '../../interfaces/interfaces';
import { N, MONO, letterColor } from '../../constants/theme';
import { getSavedAtLabel } from '../../components/LinkCard';
import { advanceInterval, handleMarkRead, handleSkipResurface } from '../../utils/resurfaceEngine';
import { cancelLinkReminder, rescheduleOnIntervalAdvance } from '../../utils/notificationScheduler';
import { Button } from '../../components/Button';
import { retryLinkAnalysis } from '../../utils/retryAnalysis';
import ActionGrid from '../../components/ActionGrid';
import PropertyRow from '../../components/PropertyRow';
import Badge from '../../components/Badge';
import TagChip from '../../components/TagChip';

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

function getRelativeTimeLabel(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 60) return `${diffMins} min ago`;
  if (diffHours < 24) return `${diffHours} hr${diffHours !== 1 ? 's' : ''} ago`;
  return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
}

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

  const savedAt = getSavedAtLabel(link.createdAt);
  const isArchived = link.state === 'archived';
  const isFallback = !link.title || link.title === 'Link';
  const displayTitle = isFallback ? link.url : link.title;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 60 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        {/* Gradient Cover */}
        <LinearGradient
          colors={['#EEF0FB', '#F5E0E9']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ height: scale(160) }}
        >
          <Pressable
            onPress={() => router.back()}
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: 'rgba(255,255,255,0.88)',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.12,
              shadowRadius: 3,
              elevation: 3,
            }}
          >
            <Ionicons name="arrow-back" size={18} color={N.text} />
          </Pressable>
        </LinearGradient>

        {!isFallback && (
          <View style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: letterColor(link.domain || '?').bg,
            borderWidth: 1,
            borderColor: N.line2,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 4,
            elevation: 3,
            marginLeft: 16,
            marginTop: -20,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Text style={{ fontSize: 22, fontWeight: '700', color: letterColor(link.domain || '?').fg }}>
              {(link.domain || '?').charAt(0).toUpperCase()}
            </Text>
          </View>
        )}

        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          {/* Title */}
          <Text style={[styles.title, isFallback && styles.titleFallback]} numberOfLines={3}>
            {displayTitle}
          </Text>

          {/* URL row */}
          <Pressable
            onPress={handleOpen}
            style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="link-outline" size={12} color={N.accent} />
            <Text style={{ fontSize: 12, color: N.accent, fontFamily: MONO }} numberOfLines={1}>
              {(() => {
                const u = link.url.replace(/^https?:\/\//, '');
                return u.length > 52 ? u.slice(0, 52) + '…' : u;
              })()}
            </Text>
          </Pressable>

          {/* Open in browser CTA */}
          <Pressable
            onPress={handleOpen}
            style={{ marginTop: 16, backgroundColor: N.accent, paddingVertical: 14, borderRadius: 12, alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Open in browser</Text>
          </Pressable>

          {/* ActionGrid */}
          <View style={{ marginTop: 20 }}>
            <ActionGrid
              actions={[
                { icon: link.pinned ? 'star' : 'star-outline', label: 'Pin', onPress: handleTogglePin, active: link.pinned },
                { icon: 'share-outline', label: 'Share', onPress: handleShare },
                { icon: isArchived ? 'arrow-undo-outline' : 'archive-outline', label: isArchived ? 'Unarchive' : 'Archive', onPress: handleToggleArchive, active: isArchived },
                { icon: 'trash-outline', label: 'Delete', onPress: handleDelete, danger: true },
              ]}
            />
          </View>

          {/* Description */}
          {link.description && !isFallback ? (
            <View style={{ marginTop: 8, marginBottom: 16 }}>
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
                <View style={{ marginTop: 8 }}>
                  <Button label={descExpanded ? 'Show Less' : 'Show More'} variant="secondary" onPress={toggleDesc} />
                </View>
              )}
            </View>
          ) : null}

          {/* Properties */}
          <Text style={styles.sectionLabel}>Properties</Text>
          <View style={{
            backgroundColor: N.canvas,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: N.line,
            overflow: 'hidden',
            marginBottom: 16,
          }}>
            <PropertyRow icon="pulse-outline" label="Status" isFirst>
              <Badge status={link.status === 'ok' ? 'alive' : link.status === 'dead' ? 'dead' : 'unknown'} />
              {link.ignored && (
                <View style={styles.ignoredBadge}>
                  <Text style={styles.ignoredText}>Ignored</Text>
                </View>
              )}
            </PropertyRow>

            {link.tags && link.tags.length > 0 && (
              <PropertyRow icon="pricetag-outline" label="Tags">
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                  {link.tags.map(tag => <TagChip key={tag} label={tag} />)}
                </View>
              </PropertyRow>
            )}

            {collection && (
              <PropertyRow icon="folder-outline" label="Collection">
                <Text style={{ fontSize: 14, color: N.ink }}>{collection.name}</Text>
              </PropertyRow>
            )}

            <PropertyRow icon="time-outline" label="Saved">
              <Text style={{ fontSize: 14, color: N.ink }}>{savedAt}</Text>
            </PropertyRow>

            <PropertyRow icon="checkmark-circle-outline" label="Last check" isLast>
              <Text style={{ fontSize: 14, color: N.ink }}>
                {link.lastCheckedAt ? getRelativeTimeLabel(link.lastCheckedAt) : 'Never'}
              </Text>
            </PropertyRow>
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

  // Scroll content
  scrollContent: {},

  // Emoji
  emojiWrap: {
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

  // Title
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: N.ink,
    letterSpacing: -0.03 * 24,
    lineHeight: 30,
  },
  titleFallback: {
    fontSize: 14,
    color: N.accent,
    fontWeight: '500',
    lineHeight: 20,
  },

  // Section label / body
  sectionLabel: {
    fontSize: 12,
    color: N.inkFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 4,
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

  // Ignored badge
  ignoredBadge: {
    backgroundColor: N.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ignoredText: { fontSize: 13, color: '#92400e', fontWeight: '600' },
});
