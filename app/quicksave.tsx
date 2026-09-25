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
import { analyzeLink, extractTitleFromUrlSlug, type AnalysisResult } from '../utils/analyzeLink';
import { preConnect } from '../utils/browserFetch';
import { assertSafeUrl, shouldSkipPreview } from '../utils/urlSafety';
import { cleanUrl } from '../utils/urlCleaner';
import { getDomain } from '../utils/urlUtils';
import { getFallbackThumbnail } from '../utils/imageValidator';
import { log, captureLinkFetch, captureQuickSave } from '../utils/sentry';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { saveLinkWithDuplicateCheck, getDistinctTags, waitForDb, getCollectionById, findByUrl, updateLink, getLinkById } from '../utils/db';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { useTheme } from '../hooks/useTheme';
import { useResponsiveSize } from '../utils/responsive';
import { minimizeApp } from '../utils/minimizeApp';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { CheckboxRow } from '../components/CheckboxRow';
import { Button } from '../components/Button';
import { PreviewCardSkeleton, ShimmerLine } from '../components/PreviewCardSkeleton';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
import { useTranslation } from 'react-i18next';
import { DEFAULT_COLLECTION_STORAGE_KEY } from '../utils/settingsKeys';
import { syncNow } from '../utils/sync/syncEngine';

type Phase = 'idle' | 'analyzing' | 'ready' | 'saving';

// How long to keep the confirmation snackbar visible before navigating away
// / finishing the share. Was 400ms (in-app) / 1500ms (standalone) — an
// arbitrarily large wait tacked onto every save with no functional purpose
// once saveLinkWithDuplicateCheck had already succeeded. Kept long enough
// for the confirmation to register (standalone needs a bit more: closing an
// OS-level share sheet feels abrupt if it snaps shut instantly), not the
// previous much larger margin.
const DISMISS_DELAY_IN_APP_MS = 250;
const DISMISS_DELAY_STANDALONE_MS = 700;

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
  // True while the optimistic preview's title is just the bare domain
  // (extractTitleFromUrlSlug found nothing usable) and analyzeLink() hasn't
  // settled yet — shows a shimmer instead of the misleading domain-as-title.
  const [titleLoading, setTitleLoading] = useState(false);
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
  // True once handleSave has successfully inserted the row. Read by the
  // background analyzeLink() patch (see analyze()) to decide whether the
  // real data, once it arrives, should update local preview state (not yet
  // saved) or the already-persisted DB row (updateLink) instead.
  const savedRef = useRef(false);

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

    // Fire-and-forget DNS+TCP+TLS warm-up the moment the shared URL is known
    // — before the DB wait, validation, or the duplicate check, none of
    // which the connection needs. This is the hottest entry point in the app
    // (the share sheet) and previously never called preConnect at all, so it
    // paid a full cold-connection cost on every share (addlink.tsx already
    // did this in four places). Safe on a URL that later fails validation —
    // preConnect() no-ops on anything assertSafeUrl rejects.
    const formatted = urlInput.trim().startsWith('http') ? urlInput.trim() : `https://${urlInput.trim()}`;
    preConnect(formatted);
    log('[quicksave analyze] ▶ input:', formatted);

    try {
      await waitForDb();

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

      // ── Optimistic preview (plan §2.3) ──────────────────────────────────
      // Show a real card immediately from what's known without any network
      // call — the duplicate check against `cleanedUrl` is a local DB read,
      // not a fetch, so it can run before analyzeLink() too, and skips the
      // fetch entirely for a re-shared link. Save is enabled right away;
      // analyzeLink() runs in the background and patches the card in place
      // (or the already-saved row, if the user taps Save before it lands —
      // see applyAnalysisPatch below).
      const cleanedUrl = cleanUrl(formatted);
      const existingByCleanedUrl = await findByUrl(cleanedUrl);
      if (existingByCleanedUrl) {
        setError(t('quickSave.alreadySaved'));
        setPhase('idle');
        return;
      }

      if (!isMountedRef.current) return;

      const domain = getDomain(cleanedUrl) || new URL(cleanedUrl).hostname;
      const optimisticId = await generateLinkId();
      const slugTitle = extractTitleFromUrlSlug(cleanedUrl);
      const optimisticData: Partial<Link> = {
        id: optimisticId,
        title: slugTitle || domain,
        description: '',
        url: cleanedUrl,
        status: 'unknown',
        domain,
        favicon: getFallbackThumbnail(domain),
        createdAt: new Date().toISOString(),
      };
      log('[quicksave analyze] ◀ optimistic preview:', JSON.stringify(optimisticData, null, 2));

      if (!isMountedRef.current) return;
      setPreview(optimisticData);
      setTitleLoading(!slugTitle);
      setPhase('ready');

      // Real analysis, in the background — NOT awaited before returning
      // control, so the card above is already interactive while this runs.
      analyzeLink(formatted)
        .then((result) => applyAnalysisPatch(optimisticId, result))
        .catch((e) => {
          // Total failure (thrown, not just a bad/gated result — those are
          // handled inside applyAnalysisPatch). The optimistic card (slug
          // title, fallback favicon) is still there and still saveable, so
          // unlike the old behaviour this does NOT revert to an error state
          // and take Save away — a reasonable-but-imperfect saved link beats
          // forcing the user to retry or give up because the network blipped.
          captureLinkFetch(e, sharedUrl);
        })
        .finally(() => {
          if (isMountedRef.current) setTitleLoading(false);
        });
    } catch (e) {
      captureLinkFetch(e, sharedUrl);
      if (isMountedRef.current) {
        setError(t('quickSave.failedToAnalyze'));
        setPhase('idle');
      }
    }
  };

  /**
   * Applies analyzeLink()'s real result once it lands, patching whichever of
   * the two the optimistic row currently is: still-unsaved local preview
   * state, or an already-persisted DB row (the user tapped Save before this
   * arrived). Field-wise — only overwrites a field the new result actually
   * improves on, mirroring the existing merge philosophy in analyzeLink.ts
   * itself (never regress a real value to something worse).
   */
  const applyAnalysisPatch = async (id: string, result: AnalysisResult) => {
    // The resolvedUrl duplicate check the old code did up front — kept, but
    // now necessarily after the fact, since resolving redirects needs the
    // network call this function is reacting to. Excludes our own row
    // (resolvedUrl commonly equals cleanedUrl for non-redirecting links,
    // which would otherwise "find" the very row we're about to create/patch).
    const existingResolved = await findByUrl(result.resolvedUrl);
    const isGenuineDuplicate = !!existingResolved && existingResolved.id !== id;

    const patch: Partial<Link> = {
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
      imageExpiresAt: result.imageExpiresAt,
      favicon: result.favicon,
    };

    if (savedRef.current) {
      // Already saved — patch the persisted row, not React state (the
      // screen has likely already navigated away by now). Never revive a
      // row the user deleted in the meantime: updateLink() itself doesn't
      // check deleted_at, so that guard has to happen here.
      if (isGenuineDuplicate) {
        // Rare: a duplicate only detectable after redirect resolution (e.g.
        // two different shortened URLs landing on the same canonical page).
        // Both rows exist now; leave reconciliation to the existing dedupe
        // pass rather than deleting user data from this background path.
        return;
      }
      try {
        const current = await getLinkById(id);
        if (!current || current.deletedAt) return;
        await updateLink(id, patch);
      } catch {
        // Best-effort — the optimistic data already saved is still valid.
      }
      return;
    }

    // Not yet saved — patch the live preview if it's still ours to patch.
    if (!isMountedRef.current) return;
    if (isGenuineDuplicate) {
      setPreview(null);
      setError(t('quickSave.alreadySaved'));
      setPhase('idle');
      return;
    }
    setPreview((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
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
        imageExpiresAt: preview.imageExpiresAt,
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

      // The row now exists — from here on, applyAnalysisPatch() (if
      // analyzeLink() is still running in the background) must patch this
      // persisted row via updateLink(), not React state the screen is about
      // to navigate away from.
      savedRef.current = true;

      showSnack(t('addLink.saved'));
      const globalRemindersEnabled = await AsyncStorage.getItem('settings_resurface_reminders_enabled');
      if (globalRemindersEnabled !== 'false' && resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
      syncNow().catch(() => {});
      AsyncStorage.setItem('lv:pending_share_sync', '1').catch(() => {});
      const dismissDelay = standalone ? DISMISS_DELAY_STANDALONE_MS : DISMISS_DELAY_IN_APP_MS;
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
              {titleLoading ? (
                <ShimmerLine height={16} width="70%" />
              ) : (
                <Text style={styles.previewTitle} numberOfLines={2}>{preview.title}</Text>
              )}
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
