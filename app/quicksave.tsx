import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
} from 'react-native';
import ShareModule from '../modules/share-module';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import validator from 'validator';
import { fetchLinkMetadata } from '../utils/linkPreview';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { resolveUrl } from '../utils/urlResolver';
import { fetchOEmbed } from '../utils/oEmbed';
import { getPlatform } from '../utils/getPlatform';
import { saveLinkWithDuplicateCheck, getDistinctTags, waitForDb, getCollectionById, findByUrl } from '../utils/db';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { N } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import { minimizeApp } from '../utils/minimizeApp';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { CheckboxRow } from '../components/CheckboxRow';
import { Button } from '../components/Button';
import { PreviewCardSkeleton } from '../components/PreviewCardSkeleton';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
import { cleanUrl } from '../utils/urlCleaner';
import { getValidThumbnail, getFallbackThumbnail, isSvgUrl } from '../utils/imageValidator';
import { useTranslation } from 'react-i18next';

type Phase = 'idle' | 'analyzing' | 'ready' | 'saving';

interface QuickSaveProps {
  sharedUrl: string;
  standalone?: boolean;
}

export function QuickSaveCore({ sharedUrl, standalone }: QuickSaveProps) {
  const { t } = useTranslation();
  const { insets } = useResponsiveSize();

  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<Partial<Link> | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [resurfaceEnabled, setResurfaceEnabled] = useState(true);
  const [reminderChoice, setReminderChoice] = useState<'tomorrow' | '1week' | '1month'>('tomorrow');
  const [ignored, setIgnored] = useState(false);
  const [error, setError] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  useEffect(() => {
    (async () => {
      const defaultReminder = await AsyncStorage.getItem('settings_default_reminder');
      if (defaultReminder === 'none') {
        setResurfaceEnabled(false);
        setReminderChoice('tomorrow');
      } else if (defaultReminder === 'tomorrow' || defaultReminder === '1week' || defaultReminder === '1month') {
        setResurfaceEnabled(true);
        setReminderChoice(defaultReminder);
      }
    })();
  }, []);

  const isMountedRef = useRef(true);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    getDistinctTags().then(setAllTags).catch(() => {});
  }, []);

  const showSnack = (msg: string) => {
    setSnackMsg(msg);
    setTimeout(() => setSnackMsg(''), 3000);
  };

  const analyze = async (urlInput: string) => {
    setPhase('analyzing');
    setError('');

    try {
      await waitForDb();

      const formatted = urlInput.trim().startsWith('http') ? urlInput.trim() : `https://${urlInput.trim()}`;
      console.log('[quicksave analyze] ▶ input:', formatted);

      if (!validator.isURL(formatted, { protocols: ['http', 'https'], require_protocol: true })) {
        console.log('[quicksave analyze] validation failed');
        setError(t('quickSave.invalidUrl'));
        setPhase('idle');
        return;
      }

      const cleanedUrl = cleanUrl(formatted);
      console.log('[quicksave analyze] cleanedUrl:', cleanedUrl);

      const { resolvedUrl, originalUrl, isShortened, status, httpStatus, isAuthGated } = await resolveUrl(cleanedUrl);
      console.log('[quicksave analyze] resolveUrl → resolvedUrl:', resolvedUrl, '| originalUrl:', originalUrl, '| isShortened:', isShortened, '| status:', status, '| httpStatus:', httpStatus, '| isAuthGated:', isAuthGated);

      const cleanedResolved = cleanUrl(resolvedUrl);
      console.log('[quicksave analyze] cleanedResolved:', cleanedResolved);

      const [existing, existingResolved, oEmbed] = await Promise.all([
        findByUrl(cleanedUrl),
        findByUrl(cleanedResolved),
        fetchOEmbed(cleanedResolved),
      ]);
      console.log('[quicksave analyze] findByUrl(original) →', existing ? JSON.stringify(existing) : 'null');
      if (existing) {
        setError(t('quickSave.alreadySaved'));
        setPhase('idle');
        return;
      }

      console.log('[quicksave analyze] findByUrl(resolved) →', existingResolved ? JSON.stringify(existingResolved) : 'null');
      if (existingResolved) {
        setError(t('quickSave.alreadySaved'));
        setPhase('idle');
        return;
      }

      console.log('[quicksave analyze] oEmbed → provider:', oEmbed?.provider, '| title:', oEmbed?.title, '| author:', oEmbed?.author, '| thumbnail:', oEmbed?.thumbnail);

      let pTitle = t('notifications.fallbackTitle');
      let pDesc = '';
      let pImage: string | null = null;
      let favicon: string | null = null;
      let oEmbedAuthor: string | null = null;

      if (oEmbed) {
        oEmbedAuthor = oEmbed.author;
        pTitle = oEmbed.title || t('notifications.fallbackTitle');
        pImage = oEmbed.thumbnail;
      } else {
        console.log('[quicksave analyze] oEmbed → no provider matched, falling back to streaming parser');
        try {
          const result = await fetchLinkMetadata(cleanedResolved);
          console.log('[quicksave analyze] linkPreview → title:', result.title, '| description:', result.description, '| images:', result.images, '| favicons:', result.favicons);
          pTitle = result.title || t('notifications.fallbackTitle');
          pDesc = result.description || '';
          pImage = result.images?.[0] || null;
          favicon = result.favicons?.[0] || null;
        } catch (e) {
          console.warn('[quicksave analyze] linkPreview failed:', e);
        }
      }

      if (!isMountedRef.current) return;

      let domain = 'unknown';
      try {
        domain = new URL(cleanedResolved).hostname.replace(/^www\./, '');
      } catch (e) {
        console.warn('[quicksave analyze] failed to extract domain from:', cleanedResolved, e);
        domain = new URL(cleanedUrl).hostname.replace(/^www\./, '');
      }
      const platformInfo = getPlatform(cleanedResolved);
      console.log('[quicksave analyze] platform → domain:', domain, '| platform:', platformInfo?.name ?? 'none');

      const validImage = getValidThumbnail(pImage, domain);
      const finalImage = validImage || undefined;
      const finalFavicon = (favicon && !isSvgUrl(favicon)) ? favicon : getFallbackThumbnail(domain);
      console.log('[quicksave analyze] thumbnail → validImage:', validImage ?? 'none (using fallback)', '| favicon:', finalFavicon);

      const previewData: Partial<Link> = {
        id: await generateLinkId(),
        title: pTitle,
        description: pDesc,
        author: oEmbedAuthor ?? undefined,
        url: cleanedResolved,
        originalUrl: originalUrl !== cleanedResolved ? originalUrl : undefined,
        status: isAuthGated ? 'unknown' : status,
        domain,
        platform: platformInfo?.name,
        platformIcon: platformInfo?.icon,
        image: finalImage,
        favicon: finalFavicon,
        createdAt: new Date().toISOString(),
      };
      console.log('[quicksave analyze] ◀ final data:', JSON.stringify(previewData, null, 2));

      setPreview(previewData);
      setPhase('ready');
    } catch (e) {
      console.error('[quicksave analyze] ✗ error:', e);
      if (isMountedRef.current) {
        setError(t('quickSave.failedToAnalyze'));
        setPhase('idle');
      }
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    if (sharedUrl && typeof sharedUrl === 'string') {
      analyze(sharedUrl).catch((e) => console.warn('[analyze] unhandled:', e));
    }
    return () => { isMountedRef.current = false; };
  }, [sharedUrl]);

  useEffect(() => {
    if (error === t('quickSave.alreadySaved')) {
      showSnack(t('quickSave.thisLinkAlreadySaved'));
      const timer = setTimeout(() => {
        if (standalone) {
          ShareModule.finishShare();
        } else if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)');
        }
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [error, standalone]);

  const handleSave = async () => {
    if (!preview) return;
    setPhase('saving');
    try {
      if (collectionId) {
        const collection = await getCollectionById(collectionId);
        if (!collection) {
          showSnack(t('addLink.collectionGone'));
          setPhase('ready');
          return;
        }
      }

      const resurfaceChanges = resurfaceEnabled
        ? prepareResurfaceOnSave(reminderChoice)
        : prepareResurfaceOnSave(null);

      const linkToSave: Link = {
        id: preview.id || await generateLinkId(),
        url: preview.url || '',
        originalUrl: preview.originalUrl,
        status: preview.status || 'unknown',
        title: preview.title || 'Link',
        description: preview.description || '',
        domain: preview.domain || '',
        platform: preview.platform,
        platformIcon: preview.platformIcon,
        image: preview.image,
        favicon: preview.favicon || '',
        createdAt: preview.createdAt || new Date().toISOString(),
        state: 'unread',
        pinned: false,
        tags,
        author: preview.author,
        ignored,
        collectionId: collectionId ?? undefined,
        resurfaceEnabled: resurfaceChanges.resurfaceEnabled,
        resurfaceIntervalIdx: resurfaceChanges.resurfaceIntervalIdx,
        lastSurfacedAt: resurfaceChanges.lastSurfacedAt,
        nextResurfaceAt: resurfaceChanges.nextResurfaceAt,
        reminderChoice: resurfaceChanges.reminderChoice,
        readAt: undefined,
        skipResurface: resurfaceChanges.skipResurface,
      };

      const result = await saveLinkWithDuplicateCheck(linkToSave);

      if (result.duplicate) {
        showSnack(t('quickSave.thisLinkAlreadyExists'));
        setPhase('ready');
        return;
      }

      if (!result.success) {
        showSnack(t('addLink.saveFailed'));
        setPhase('ready');
        return;
      }

      showSnack(t('addLink.saved'));
      if (resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
      setTimeout(() => {
        if (standalone && Platform.OS === 'android') {
          ShareModule.finishShare();
        } else if (Platform.OS === 'android') {
          router.replace('/(tabs)');
          minimizeApp();
        } else if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)');
        }
      }, 400);
    } catch {
      setPhase('ready');
      showSnack(t('quickSave.failedToSave'));
    }
  };

  const handleClose = () => {
    if (standalone) {
      ShareModule.finishShare();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={handleClose} style={styles.closeBtn}>
          <Ionicons name="close" size={20} color={N.inkMuted} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('quickSave.title')}</Text>
        <View style={styles.closeBtn} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={{ paddingBottom: 120 + insets.bottom }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.body}>
          {phase === 'analyzing' ? (
            <PreviewCardSkeleton />
          ) : preview ? (
            <View style={styles.previewCard}>
              <Text style={styles.previewTitle} numberOfLines={2}>{preview.title}</Text>
              {preview.description ? (
                <Text style={styles.previewDesc} numberOfLines={1}>{preview.description}</Text>
              ) : null}
              <View style={styles.previewMeta}>
                <Ionicons name="globe-outline" size={12} color={N.inkFaint} />
                <Text style={styles.previewDomain}>{preview.domain}</Text>
                {preview.platform && (
                  <>
                    <Text style={styles.dot}>·</Text>
                    <Text style={styles.previewDomain}>{preview.platform}</Text>
                  </>
                )}
              </View>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBlock}>
              <Ionicons name="alert-circle" size={20} color={N.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <CheckboxRow
            checked={ignored}
            onToggle={() => setIgnored(v => !v)}
            label={t('addLink.ignoreThisLink')}
            hint={t('addLink.ignoreDescription')}
          />

          {/* Remind Me section */}
          <View style={styles.remindSection}>
            <CheckboxRow
              checked={resurfaceEnabled}
              onToggle={() => setResurfaceEnabled(v => !v)}
              label={t('addLink.remindMe')}
              hint={t('addLink.remindDescription')}
              tooltip={t('quickSave.remindDescription')}
            />

            {resurfaceEnabled && (
              <View style={styles.reminderPicker}>
                {([
                  { key: 'tomorrow', emoji: '☀️', label: t('settings.defaultReminder.options.tomorrow') },
                  { key: '1week',    emoji: '📅', label: t('settings.defaultReminder.options.1week') },
                  { key: '1month',   emoji: '🚩', label: t('settings.defaultReminder.options.1month') },
                ] as const).map(({ key, emoji, label }) => (
                  <Pressable
                    key={key}
                    style={styles.reminderOption}
                    onPress={() => setReminderChoice(key)}
                  >
                    <Ionicons
                      name={reminderChoice === key ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={reminderChoice === key ? N.accent : N.inkFaint}
                    />
                    <Text style={styles.reminderEmoji}>{emoji}</Text>
                    <Text style={[styles.reminderLabel, reminderChoice === key && styles.reminderLabelActive]}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            <CheckboxRow
              checked={!resurfaceEnabled}
              onToggle={() => setResurfaceEnabled(v => !v)}
              label={t('addLink.justKeepIt')}
              hint={t('addLink.justKeepDescription')}
              tooltip={t('quickSave.justKeepDescription')}
            />
          </View>

          {/* Tags */}
          <View style={styles.tagSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="filter-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>{t('addLink.tags')}</Text>
            </View>
            <TagInput tags={tags} onChange={setTags} allTags={allTags} placeholder={t('quickSave.addTagPlaceholder')} onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)} />
          </View>

          {/* Collection */}
          <View style={styles.collectionSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="file-tray-full-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>{t('addLink.collection')}</Text>
            </View>
            <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
          </View>

          {/* Save */}
          <View style={styles.buttonRow}>
            <Button label={t('quickSave.saveLink')} variant="primary" disabled={phase === 'saving' || !preview} loading={phase === 'saving'} onPress={handleSave} style={{ flex: 1 }} />
            <Button label={t('common.cancel')} variant="secondary" onPress={handleClose} />
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      {snackMsg ? (
        <View style={styles.snack}>
          <Text style={styles.snackText}>{snackMsg}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function QuicksaveRoute() {
  const { sharedUrl } = useLocalSearchParams<{ sharedUrl?: string }>();
  if (!sharedUrl || typeof sharedUrl !== 'string') return null;
  return <QuickSaveCore sharedUrl={sharedUrl} />;
}

export default QuicksaveRoute;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: N.ink,
  },

  scroll: { flex: 1 },
  body: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16, gap: 16 },

  errorBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 14,
    backgroundColor: '#fef2f2',
    borderRadius: 10,
  },
  errorText: { fontSize: 14, color: N.danger, flex: 1 },

  previewCard: {
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 12,
    padding: 16,
    gap: 6,
    backgroundColor: N.panel,
  },
  previewTitle: { fontSize: 16, fontWeight: '600', color: N.ink, lineHeight: 22 },
  previewDesc: { fontSize: 14, color: N.inkMuted, lineHeight: 20 },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  previewDomain: { fontSize: 12, color: N.inkFaint },
  dot: { color: N.inkFaint },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: N.inkFaint,
    letterSpacing: 0.4,
    textTransform: 'uppercase' as any,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  tagSection: { marginTop: 18 },
  collectionSection: { marginTop: 18 },

  // Remind Me section
  remindSection: { gap: 12 },
  reminderPicker: {
    flexDirection: 'column',
    gap: 4,
  },
  reminderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  reminderOptionActive: {},
  reminderEmoji: { fontSize: 15 },
  reminderLabel: { fontSize: 14, color: N.inkMuted },
  reminderLabelActive: { color: N.accent, fontWeight: '600' },

  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    alignItems: 'center',
  },

  snack: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: N.ink,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
  },
  snackText: { color: N.bg, fontSize: 14, fontWeight: '500' },
});
