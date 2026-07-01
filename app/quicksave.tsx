import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { analyzeLink } from '../utils/analyzeLink';
import { assertSafeUrl, shouldSkipPreview } from '../utils/urlSafety';
import { cleanUrl } from '../utils/urlCleaner';
import { getDomain } from '../utils/urlUtils';
import { getFallbackThumbnail } from '../utils/imageValidator';
import { log, captureLinkFetch, captureQuickSave } from '../utils/sentry';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { saveLinkWithDuplicateCheck, getDistinctTags, waitForDb, getCollectionById, findByUrl } from '../utils/db';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { useTheme } from '../hooks/useTheme';
import { useResponsiveSize } from '../utils/responsive';
import { minimizeApp } from '../utils/minimizeApp';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { CheckboxRow } from '../components/CheckboxRow';
import { Button } from '../components/Button';
import { PreviewCardSkeleton } from '../components/PreviewCardSkeleton';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
import { useTranslation } from 'react-i18next';
import { DEFAULT_COLLECTION_STORAGE_KEY } from '../utils/settingsKeys';
import { syncNow } from '../utils/sync/syncEngine';

type Phase = 'idle' | 'analyzing' | 'ready' | 'saving';

interface QuickSaveProps {
  sharedUrl: string;
  standalone?: boolean;
}

export function QuickSaveCore({ sharedUrl, standalone }: QuickSaveProps) {
  const { t } = useTranslation();
  const { insets } = useResponsiveSize();
  const T = useTheme();

  const styles = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: T.canvas },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: T.hairline,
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
      color: T.ink,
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
    errorText: { fontSize: 14, color: T.dead, flex: 1 },

    previewCard: {
      borderWidth: 1,
      borderColor: T.hairline,
      borderRadius: 12,
      padding: 16,
      gap: 6,
      backgroundColor: T.surface,
    },
    previewTitle: { fontSize: 16, fontWeight: '600', color: T.ink, lineHeight: 22 },
    previewDesc: { fontSize: 14, color: T.ink2, lineHeight: 20 },
    previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    previewDomain: { fontSize: 12, color: T.ink3 },
    dot: { color: T.ink3 },

    sectionLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: T.ink3,
      letterSpacing: 0.4,
      textTransform: 'uppercase' as const,
    },
    sectionLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
    },
    tagSection: { marginTop: 18 },
    collectionSection: { marginTop: 18 },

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
    reminderLabel: { fontSize: 14, color: T.ink2 },
    reminderLabelActive: { color: T.violet, fontWeight: '600' },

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
      backgroundColor: T.ink,
      borderRadius: 10,
      padding: 14,
      alignItems: 'center',
    },
    snackText: { color: T.screen, fontSize: 14, fontWeight: '500' },
  }), [T]);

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

      const savedCollectionId = await AsyncStorage.getItem(DEFAULT_COLLECTION_STORAGE_KEY);
      if (savedCollectionId) {
        const collection = await getCollectionById(savedCollectionId).catch(() => null);
        if (collection) {
          setCollectionId(collection.id);
        } else {
          await AsyncStorage.removeItem(DEFAULT_COLLECTION_STORAGE_KEY);
        }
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
      log('[quicksave analyze] ▶ input:', formatted);

      if (!validator.isURL(formatted, { protocols: ['http', 'https'], require_protocol: true, require_tld: false })) {
        log('[quicksave analyze] validation failed');
        setError(t('quickSave.invalidUrl'));
        setPhase('idle');
        return;
      }

      if (shouldSkipPreview(formatted)) {
        const cleaned = cleanUrl(formatted, { preserveScheme: true });
        const domain = getDomain(cleaned) || new URL(cleaned).hostname;

        const existing = await findByUrl(cleaned);
        if (existing) {
          setError(t('quickSave.alreadySaved'));
          setPhase('idle');
          return;
        }

        if (!isMountedRef.current) return;

        const skipPreviewData: Partial<Link> = {
          id: await generateLinkId(),
          title: domain,
          description: '',
          url: cleaned,
          status: 'unknown',
          domain,
          favicon: getFallbackThumbnail(domain),
          createdAt: new Date().toISOString(),
        };
        log('[quicksave analyze] ◀ skip-preview link:', JSON.stringify(skipPreviewData, null, 2));

        setPreview(skipPreviewData);
        setPhase('ready');
        return;
      }

      const safety = assertSafeUrl(formatted);
      if (!safety.ok) {
        setError(t('quickSave.privateNetwork'));
        setPhase('idle');
        return;
      }

      const result = await analyzeLink(formatted);

      const [existing, existingResolved] = await Promise.all([
        findByUrl(result.cleanedUrl),
        findByUrl(result.resolvedUrl),
      ]);
      if (existing || existingResolved) {
        setError(t('quickSave.alreadySaved'));
        setPhase('idle');
        return;
      }

      if (!isMountedRef.current) return;

      const previewData: Partial<Link> = {
        id: await generateLinkId(),
        title: result.title,
        description: result.description,
        author: result.author,
        url: result.resolvedUrl,
        originalUrl: result.originalUrl !== result.resolvedUrl ? result.originalUrl : undefined,
        status: result.isAuthGated ? 'unknown' : result.status,
        errorDetail: result.errorDetail,
        domain: result.domain,
        platform: result.platform,
        image: result.image,
        favicon: result.favicon,
        createdAt: new Date().toISOString(),
      };
      log('[quicksave analyze] ◀ final data:', JSON.stringify(previewData, null, 2));

      setPreview(previewData);
      setPhase('ready');
    } catch (e) {
      captureLinkFetch(e, sharedUrl);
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
        errorDetail: preview.errorDetail,
        title: preview.title || 'Link',
        description: preview.description || '',
        domain: preview.domain || '',
        platform: preview.platform,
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
      const globalRemindersEnabled = await AsyncStorage.getItem('settings_resurface_reminders_enabled');
      if (globalRemindersEnabled !== 'false' && resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
      syncNow().catch(() => {});
      AsyncStorage.setItem('lv:pending_share_sync', '1').catch(() => {});
      const dismissDelay = standalone ? 1500 : 400;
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
      }, dismissDelay);
    } catch (e) {
      captureQuickSave(e);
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
          <Ionicons name="close" size={20} color={T.ink2} />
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
                <Ionicons name="globe-outline" size={12} color={T.ink3} />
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
              <Ionicons name="alert-circle" size={20} color={T.dead} />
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
                      color={reminderChoice === key ? T.violet : T.ink3}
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
              <Ionicons name="filter-outline" size={11} color={T.ink3} />
              <Text style={styles.sectionLabel}>{t('addLink.tags')}</Text>
            </View>
            <TagInput tags={tags} onChange={setTags} allTags={allTags} placeholder={t('quickSave.addTagPlaceholder')} onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)} />
          </View>

          {/* Collection */}
          <View style={styles.collectionSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="file-tray-full-outline" size={11} color={T.ink3} />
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
