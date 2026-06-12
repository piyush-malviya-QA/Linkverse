import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { getLinkById, updateLink, deleteLink, getCollectionById } from '../../utils/db';
import { useResponsiveSize } from '../../utils/responsive';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Link as LinkType, Collection } from '../../interfaces/interfaces';
import { DARK, MONO } from '../../constants/theme';
import { getSavedAtLabel } from '../../components/LinkCard';
import { advanceInterval, handleMarkRead, handleRequeueResurface, handleLinkOpened } from '../../utils/resurfaceEngine';
import { cancelLinkReminder, rescheduleOnIntervalAdvance } from '../../utils/notificationScheduler';
import { Button } from '../../components/Button';
import ActionGrid from '../../components/ActionGrid';
import { imageSource } from '../../utils/imageHeaders';
import PropertyRow from '../../components/PropertyRow';
import Badge from '../../components/Badge';
import TagChip from '../../components/TagChip';
import { useTranslation } from 'react-i18next';
import { Snackbar } from 'react-native-paper';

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
  const [snackbar, setSnackbar] = useState<{ visible: boolean; message: string }>({ visible: false, message: '' });
  const [bannerError, setBannerError] = useState(false);
  const { insets, scale } = useResponsiveSize();
  const { t } = useTranslation();

  function getRelativeTimeLabel(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    if (diffMs < 0) return t('links.relativeTime.justNow');
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 60) return t('links.relativeTime.minAgo', { minutes: diffMins });
    if (diffHours < 24) {
      return diffHours === 1
        ? t('links.relativeTime.hrAgo', { hours: diffHours })
        : t('links.relativeTime.hrsAgo', { hours: diffHours });
    }
    return diffDays === 1
      ? t('links.relativeTime.dayAgo', { days: diffDays })
      : t('links.relativeTime.daysAgo', { days: diffDays });
  }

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
      Alert.alert(t('common.error'), t('links.failedLoad'));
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
      Alert.alert(t('common.error'), t('links.failedUpdate'));
    }
  };

  const handleToggleArchive = async () => {
    if (!link) return;
    try {
      const nextState: LinkType['state'] = link.state === 'archived' ? 'unread' : 'archived';
      await persistUpdate({ state: nextState });
    } catch {
      Alert.alert(t('common.error'), t('links.failedUpdate'));
    }
  };

  const handleToggleIgnore = async () => {
    if (!link) return;
    try {
      await persistUpdate({ ignored: !link.ignored });
    } catch {
      Alert.alert(t('common.error'), t('links.failedUpdate'));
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
      setSnackbar({ visible: true, message: t('resurface.doneSnack') });
    } catch {
      Alert.alert(t('common.error'), t('links.failedUpdate'));
    }
  };

  const handleRequeue = async () => {
    if (!link) return;
    const changes = handleRequeueResurface(link);
    await updateLink(link.id, changes);
    setLink(prev => prev ? { ...prev, ...changes } : prev);
    setSnackbar({ visible: true, message: t('resurface.requeued') });
  };

  const handleSnooze = async () => {
    if (!link) return;
    try {
      const changes = handleLinkOpened(link);
      await updateLink(link.id, changes);
      setLink(prev => prev ? { ...prev, ...changes } : prev);
      const nextAt = changes.nextResurfaceAt ? new Date(changes.nextResurfaceAt) : null;
      if (nextAt) {
        const notifId = await rescheduleOnIntervalAdvance(link, nextAt);
        if (notifId) {
          await updateLink(link.id, { notificationId: notifId });
          setLink(prev => prev ? { ...prev, notificationId: notifId } : prev);
        }
        const days = Math.ceil((nextAt.getTime() - Date.now()) / 86400000);
        setSnackbar({ visible: true, message: t('resurface.snoozeSnack', { count: days }) });
      } else {
        setSnackbar({ visible: true, message: t('resurface.allCaughtUp') });
      }
    } catch {
      Alert.alert(t('common.error'), t('links.failedUpdate'));
    }
  };

  const handleDelete = async () => {
    Alert.alert(t('links.deleteAlert.title'), t('links.deleteAlert.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteLink(id as string);
            router.back();
          } catch {
            Alert.alert(t('common.error'), t('links.failedDelete'));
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

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>{t('common.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!link) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>{t('links.notFound')}</Text>
          <Button label={t('links.goBack')} variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const savedAt = getSavedAtLabel(link.createdAt);
  const isArchived = link.state === 'archived';
  const isFallback = !link.title || link.title === 'Link';
  const isResurfacing = !!link.resurfaceEnabled && !link.skipResurface && !link.readAt;
  const displayTitle = isFallback ? link.url : link.title;

  const hasImage = !bannerError && !!link.image?.startsWith('http');
  const hasFavicon = !!link.favicon;

  const snoozeDisabled = isResurfacing && !!link.nextResurfaceAt && new Date(link.nextResurfaceAt) > new Date();
  const snoozeDaysRemaining = link.nextResurfaceAt
    ? Math.ceil((new Date(link.nextResurfaceAt).getTime() - Date.now()) / 86400000)
    : 0;

  return (
    <SafeAreaView style={[styles.container, { flex: 1 }]} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 60 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        {/* Banner: image or gradient */}
        {hasImage ? (
          <View style={{ position: 'relative' }}>
              <Image
                source={imageSource(link.image!)}
                style={{ width: '100%', height: scale(200) }}
                contentFit="cover"
                onError={() => setBannerError(true)}
              />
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
                <Ionicons name="arrow-back" size={18} color={DARK.ink} />
              </Pressable>
            </View>
          ) : (
            <LinearGradient
              colors={['#2A1554', '#7C3AED', '#D8B4FE']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ height: scale(200) }}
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
                <Ionicons name="arrow-back" size={18} color={DARK.ink} />
              </Pressable>
          </LinearGradient>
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
            <Ionicons name="link-outline" size={12} color={DARK.violetBright} />
            <Text style={{ fontSize: 12, color: DARK.violetBright, fontFamily: MONO }} numberOfLines={1}>
              {(() => {
                const u = link.url.replace(/^https?:\/\//, '');
                return u.length > 52 ? u.slice(0, 52) + '…' : u;
              })()}
            </Text>
          </Pressable>

          {/* Open in browser CTA */}
          <Pressable onPress={handleOpen} style={{ marginTop: 16, borderRadius: 12, overflow: 'hidden' }}>
            <LinearGradient
              colors={['#7C3AED', '#A855F7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ paddingVertical: 14, alignItems: 'center' }}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{t('links.openInBrowser')}</Text>
            </LinearGradient>
          </Pressable>

          {/* ActionGrid */}
          <View style={{ marginTop: 20 }}>
            <ActionGrid
              actions={[
                ...(isResurfacing ? [
                  {
                    icon: 'time-outline' as const,
                    label: snoozeDisabled ? `Snoozed · ${snoozeDaysRemaining}d` : t('components.linkRow.snooze'),
                    onPress: handleSnooze,
                    active: isResurfacing && !snoozeDisabled,
                    disabled: snoozeDisabled,
                  },
                  { icon: 'checkmark-circle-outline' as const, label: t('components.linkRow.done'),   onPress: handleMarkAsRead },
                ] : link.resurfaceEnabled ? [
                  { icon: 'refresh-outline' as const, label: t('components.linkRow.requeue'), onPress: handleRequeue },
                ] : []),
                { icon: link.pinned ? 'star' : 'star-outline', label: t(link.pinned ? 'links.actions.unpin' : 'links.actions.pin'), onPress: handleTogglePin, active: !!link.pinned },
                { icon: 'share-outline', label: t('links.actions.share'), onPress: handleShare },
                { icon: isArchived ? 'arrow-undo-outline' : 'archive-outline', label: t(isArchived ? 'links.actions.unarchive' : 'links.actions.archive'), onPress: handleToggleArchive, active: isArchived },
                { icon: 'trash-outline', label: t('links.actions.delete'), onPress: handleDelete, danger: true },
              ]}
            />
          </View>

          {/* Description */}
          {link.description && !isFallback ? (
            <View style={{ marginTop: 8, marginBottom: 16 }}>
              <Text style={styles.sectionLabel}>{t('links.description')}</Text>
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
                  <Button label={descExpanded ? t('links.showLess') : t('links.showMore')} variant="secondary" onPress={toggleDesc} />
                </View>
              )}
            </View>
          ) : null}

          {/* Properties */}
          <Text style={styles.sectionLabel}>{t('links.properties')}</Text>
          <View style={{
            backgroundColor: DARK.surface,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: DARK.hairline,
            overflow: 'hidden',
            marginBottom: 16,
          }}>
            <PropertyRow icon="pulse-outline" label={t('links.propertiesLabels.status')} isFirst>
              <Badge
                status={link.status === 'ok' ? 'alive' : link.status === 'dead' ? 'dead' : 'unknown'}
                errorDetail={link.errorDetail}
              />
              {link.ignored && (
                <View style={styles.ignoredBadge}>
                  <Text style={styles.ignoredText}>{t('links.statusBadges.ignored')}</Text>
                </View>
              )}
            </PropertyRow>

            {link.tags && link.tags.length > 0 && (
              <PropertyRow icon="pricetag-outline" label={t('links.propertiesLabels.tags')}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                  {link.tags.map(tag => <TagChip key={tag} label={tag} />)}
                </View>
              </PropertyRow>
            )}

            {collection && (
              <PropertyRow icon="folder-outline" label={t('links.propertiesLabels.collection')}>
                <Text style={{ fontSize: 14, color: DARK.ink }}>{collection.name}</Text>
              </PropertyRow>
            )}

            {link.author ? (
              <PropertyRow icon="person-outline" label={t('links.propertiesLabels.author')}>
                <Text style={{ fontSize: 14, color: DARK.ink }} numberOfLines={1}>{link.author}</Text>
              </PropertyRow>
            ) : null}

            <PropertyRow icon="time-outline" label={t('links.propertiesLabels.saved')}>
              <Text style={{ fontSize: 14, color: DARK.ink }}>{savedAt}</Text>
            </PropertyRow>

            <PropertyRow icon="checkmark-circle-outline" label={t('links.propertiesLabels.lastCheck')} isLast>
              <Text style={{ fontSize: 14, color: DARK.ink }}>
                {link.lastCheckedAt ? getRelativeTimeLabel(link.lastCheckedAt) : t('links.propertiesLabels.never')}
              </Text>
            </PropertyRow>
          </View>
        </View>
      </ScrollView>
      <Snackbar
        visible={snackbar.visible}
        onDismiss={() => setSnackbar(s => ({ ...s, visible: false }))}
        duration={3000}
      >
        {snackbar.message}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.canvas },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 18, color: DARK.ink3 },

  // Scroll content
  scrollContent: {},

  // Title
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: DARK.ink,
    letterSpacing: -0.03 * 24,
    lineHeight: 30,
  },
  titleFallback: {
    fontSize: 14,
    color: DARK.violetBright,
    fontWeight: '500',
    lineHeight: 20,
  },

  // Section label / body
  sectionLabel: {
    fontSize: 12,
    color: DARK.ink3,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 4,
  },
  bodyText: { fontSize: 15, lineHeight: 23, color: DARK.ink },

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
  bullet: { fontSize: 15, lineHeight: 23, color: DARK.ink3, marginRight: 8, minWidth: 14 },
  listContent: { flex: 1 },
  paragraphGap: { height: 8 },
  bold: { fontWeight: '700', color: DARK.ink },
  italic: { fontStyle: 'italic', color: DARK.ink },
  inlineLink: { color: DARK.violetBright, fontWeight: '500' },

  // Ignored badge
  ignoredBadge: {
    backgroundColor: 'rgba(251,191,36,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ignoredText: { fontSize: 13, color: '#FBBF24', fontWeight: '600' },
});
