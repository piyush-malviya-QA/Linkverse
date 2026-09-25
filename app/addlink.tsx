import { useTranslation } from 'react-i18next';
import { saveLinkWithDuplicateCheck, getDistinctTags, getCollectionById, findByUrl } from '../utils/db';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
import { syncNow } from '../utils/sync/syncEngine';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  Pressable,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import validator from 'validator';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { analyzeLink } from '../utils/analyzeLink';
import { letterGradient, MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { LinearGradient } from 'expo-linear-gradient';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { extractUrl } from '../utils/urlExtractor';
import { preConnect } from '../utils/browserFetch';
import { cleanUrl } from '../utils/urlCleaner';
import { assertSafeUrl, shouldSkipPreview } from '../utils/urlSafety';
import { getDomain } from '../utils/urlUtils';
import { getFallbackThumbnail } from '../utils/imageValidator';
import { log } from '../utils/sentry';
import { useResponsiveSize } from '../utils/responsive';
import i18n from '../locales';
import NavBar from '../components/NavBar';
import OptionCard from '../components/OptionCard';
import RadioOption from '../components/RadioOption';
import FieldLabel from '../components/FieldLabel';
import PlainInput from '../components/PlainInput';
import { PreviewCardSkeleton } from '../components/PreviewCardSkeleton';
import { DEFAULT_COLLECTION_STORAGE_KEY } from '../utils/settingsKeys';
export default function AddLink() {
  const [url, setUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
  const [urlError, setUrlError] = useState('');
  const [snackMsg, setSnackMsg] = useState('');
  const [ignored, setIgnored] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [defaultCollectionId, setDefaultCollectionId] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [resurfaceEnabled, setResurfaceEnabled] = useState(true);
  const [reminderChoice, setReminderChoice] = useState<'tomorrow' | '1week' | '1month'>('tomorrow');
  const [headerHeight, setHeaderHeight] = useState(0);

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
          setDefaultCollectionId(collection.id);
          setCollectionId(collection.id);
        } else {
          await AsyncStorage.removeItem(DEFAULT_COLLECTION_STORAGE_KEY);
        }
      }
    })();
  }, []);
  const { insets } = useResponsiveSize();

  const { sharedUrl } = useLocalSearchParams();
  const scrollRef = useRef<ScrollView>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedSharedUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  const { t } = useTranslation();
  const T = useTheme();

  const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
    if (!input?.trim()) return { isValid: false, error: t('addLink.emptyUrl') };
    let formatted = input.trim();
    if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
      formatted = 'https://' + formatted;
    }
    const isValid = validator.isURL(formatted, {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_host: true,
      require_valid_protocol: true,
      require_tld: false,
    });
    if (isValid) return { isValid: true, url: formatted };

    const extracted = extractUrl(input.trim());
    if (extracted) {
      let extFormatted = extracted;
      if (!extFormatted.startsWith('http://') && !extFormatted.startsWith('https://')) {
        extFormatted = 'https://' + extFormatted;
      }
      if (validator.isURL(extFormatted, { protocols: ['http', 'https'], require_protocol: true, require_host: true, require_valid_protocol: true, require_tld: false })) {
        return { isValid: true, url: extFormatted };
      }
    }

    return { isValid: false, error: t('addLink.invalidUrl') };
  };

  useEffect(() => {
    getDistinctTags().then(setAllTags).catch(() => {});
  }, []);

  const showSnack = (msg: string) => {
    setSnackMsg(msg);
    setTimeout(() => setSnackMsg(''), 3000);
  };

  const clearAll = () => {
    setUrl('');
    setIsAnalyzing(false);
    setLinkData(null);
    setUrlError('');
    setIgnored(false);
    setTags([]);
    setCollectionId(defaultCollectionId);
    setResurfaceEnabled(true);
    setReminderChoice('tomorrow');
    processedSharedUrlRef.current = null;
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    if (sharedUrlTimeoutRef.current) { clearTimeout(sharedUrlTimeoutRef.current); sharedUrlTimeoutRef.current = null; }
  };

  const analyzeUrl = async (urlToAnalyze: string) => {
    if (isAnalyzing) return;
    const validation = validateUrl(urlToAnalyze);
      if (!validation.isValid) {
      setUrlError(validation.error || t('addLink.invalidUrl'));
      return;
    }

    if (shouldSkipPreview(validation.url!)) {
      setUrlError('');
      setIsAnalyzing(true);
      try {
        const cleaned = cleanUrl(validation.url!, { preserveScheme: true });
        const domain = getDomain(cleaned) || new URL(cleaned).hostname;

        const existing = await findByUrl(cleaned);
        if (existing) {
          setUrlError(t('addLink.duplicate'));
          setIsAnalyzing(false);
          setTimeout(() => {
            clearAll();
            router.back();
          }, 1500);
          return;
        }

        const newLinkData: Partial<Link> = {
          id: await generateLinkId(),
          title: domain,
          description: '',
          url: cleaned,
          status: 'unknown',
          domain,
          favicon: getFallbackThumbnail(domain),
          createdAt: new Date().toISOString(),
          ignored,
        };
        log('[analyzeUrl] ◀ skip-preview link:', JSON.stringify(newLinkData, null, 2));

        if (!isMountedRef.current) return;
        setLinkData(newLinkData);
      } catch (e) {
        console.error('[analyzeUrl] ✗ error:', e);
        const errorMessage = e instanceof Error ? e.message : i18n.t('notifications.unknownError');
        setUrlError(t('addLink.analysisFailed', { message: errorMessage }));
      } finally {
        setIsAnalyzing(false);
      }
      return;
    }

    const safety = assertSafeUrl(validation.url!);
    if (!safety.ok) {
      setUrlError(t('addLink.privateNetwork'));
      return;
    }

    setUrlError('');
    setIsAnalyzing(true);

    try {
      log('[analyzeUrl] ▶ input:', validation.url);

      const result = await analyzeLink(validation.url!);
      if (!isMountedRef.current) return;

      const [existingByOriginal, existingByResolved] = await Promise.all([
        findByUrl(result.cleanedUrl),
        findByUrl(result.resolvedUrl),
      ]);
      if (existingByOriginal || existingByResolved) {
        setUrlError(t('addLink.duplicate'));
        setIsAnalyzing(false);
        setTimeout(() => {
          clearAll();
          router.back();
        }, 1500);
        return;
      }

      if (result.status === 'dead') {
        if (!ignored) {
          setUrlError(t('addLink.deadUrl'));
          setIsAnalyzing(false);
          return;
        }
        showSnack(t('addLink.deadSaving'));
      }

      if (result.isAuthGated) showSnack(t('addLink.authGated'));

      // Substack notes: use first line of description as title
      const isSubstackNote = /substack\.com\/@[^/]+\/note\//.test(result.resolvedUrl);
      const firstDescLine = result.description?.split('\n').find(l => l.trim()) || '';
      const finalTitle = isSubstackNote && firstDescLine ? firstDescLine : result.title;

      const newLinkData: Partial<Link> = {
        id: await generateLinkId(),
        title: finalTitle,
        description: result.description,
        author: result.author,
        url: result.resolvedUrl,
        originalUrl: result.originalUrl !== result.resolvedUrl ? result.originalUrl : undefined,
        status: result.status,
        errorDetail: result.errorDetail,
        domain: result.domain,
        platform: result.platform,
        image: result.image,
        imageExpiresAt: result.imageExpiresAt,
        favicon: result.favicon,
        createdAt: new Date().toISOString(),
        ignored,
      };
      log('[analyzeUrl] ◀ final data:', JSON.stringify(newLinkData, null, 2));

      if (!isMountedRef.current) return;
      setLinkData(newLinkData);
    } catch (e) {
      console.error('[analyzeUrl] ✗ error:', e);
      const errorMessage = e instanceof Error ? e.message : i18n.t('notifications.unknownError');
      setUrlError(t('addLink.analysisFailed', { message: errorMessage }));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!linkData || !linkData.id) return;
    try {
      if (collectionId) {
        const collection = await getCollectionById(collectionId);
        if (!collection) {
          showSnack(t('addLink.collectionGone'));
          return;
        }
      }

      const resurfaceChanges = resurfaceEnabled
        ? prepareResurfaceOnSave(reminderChoice)
        : prepareResurfaceOnSave(null);

      const linkToSave: Link = {
        id: linkData.id,
        url: linkData.url || '',
        originalUrl: linkData.originalUrl,
        status: linkData.status || 'unknown',
        errorDetail: linkData.errorDetail,
        title: linkData.title || i18n.t('notifications.fallbackTitle'),
        description: linkData.description || '',
        domain: linkData.domain || '',
        platform: linkData.platform,
        image: linkData.image,
        imageExpiresAt: linkData.imageExpiresAt,
        favicon: linkData.favicon || '',
        createdAt: linkData.createdAt || new Date().toISOString(),
        state: 'unread',
        pinned: false,
        tags,
        author: linkData.author,
        ignored: linkData.ignored ?? false,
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
        showSnack(t('addLink.duplicate'));
        return;
      }

      if (!result.success) {
        showSnack(t('addLink.saveFailed'));
        return;
      }

      showSnack(t('addLink.saved'));
      const globalRemindersEnabled = await AsyncStorage.getItem('settings_resurface_reminders_enabled');
      if (globalRemindersEnabled !== 'false' && resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
      syncNow().catch(() => {});
      AsyncStorage.setItem('lv:pending_share_sync', '1').catch(() => {});
      clearAll();
      router.back();
    } catch (err) {
      console.error('[handleSave] error:', err);
      const errorMessage = err instanceof Error ? err.message : i18n.t('notifications.unknownError');
      showSnack(t('addLink.analysisFailed', { message: errorMessage }));
    }
  };

  const handleSubmit = () => {
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    Keyboard.dismiss();
    if (url.trim()) analyzeUrl(url.trim());
  };

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text) {
      const extracted = extractUrl(text.trim());
      const urlToUse = extracted || text.trim();
      setUrl(urlToUse);
      setUrlError('');
      if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
      setLinkData(null);
      if (urlToUse) {
        const formattedForValidation = urlToUse.startsWith('http') ? urlToUse : 'https://' + urlToUse;
        if (validator.isURL(formattedForValidation, {
          protocols: ['http', 'https'],
          require_protocol: true,
          require_valid_protocol: true,
          allow_underscores: true,
          require_tld: false,
        })) {
          preConnect(cleanUrl(formattedForValidation));
          timeoutRef.current = setTimeout(() => {
            Keyboard.dismiss();
            analyzeUrl(urlToUse);
          }, 800);
        }
      }
    }
  };

  const handleUrlChange = (text: string) => {
    setUrl(text);
    setUrlError('');
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setLinkData(null);

    const trimmed = text.trim();
    if (!trimmed) return;

    const directCheck = validator.isURL(trimmed.startsWith('http') ? trimmed : 'https://' + trimmed, {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_valid_protocol: true,
      allow_underscores: true,
      require_tld: false,
    });

    if (directCheck) {
        preConnect(cleanUrl(trimmed.startsWith('http') ? trimmed : 'https://' + trimmed));
      timeoutRef.current = setTimeout(() => {
        Keyboard.dismiss();
        analyzeUrl(trimmed);
      }, 800);
      return;
    }

    const extracted = extractUrl(trimmed);
    if (extracted) {
      const formattedExtracted = extracted.startsWith('http') ? extracted : 'https://' + extracted;
      if (validator.isURL(formattedExtracted, { protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true, allow_underscores: true, require_tld: false })) {
        setUrl(formattedExtracted);
        preConnect(cleanUrl(formattedExtracted));
        timeoutRef.current = setTimeout(() => {
          Keyboard.dismiss();
          analyzeUrl(formattedExtracted);
        }, 800);
      }
    }
  };

  useEffect(() => {
    if (sharedUrl && typeof sharedUrl === 'string' && sharedUrl !== processedSharedUrlRef.current) {
      processedSharedUrlRef.current = sharedUrl;
      setUrl(sharedUrl);
      const formatted = sharedUrl.startsWith('http') ? sharedUrl : 'https://' + sharedUrl;
      preConnect(cleanUrl(formatted));
      sharedUrlTimeoutRef.current = setTimeout(() => {
        analyzeUrl(sharedUrl).catch((e) => console.warn('[analyzeUrl] unhandled in sharedUrl timeout:', e));
      }, 500);
    }
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (sharedUrlTimeoutRef.current) clearTimeout(sharedUrlTimeoutRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUrl]);

  const canSave = !!linkData && !isAnalyzing;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.screen }} edges={['top']}>
      <View onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}>
        <NavBar title={t('addLink.title')} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 }}>
            {/* Skeleton preview — shown while analyzing, replaced by real card once loaded */}
            {isAnalyzing && !linkData && <PreviewCardSkeleton />}

            {/* URL Input — hidden while analyzing or when preview is shown */}
            {!isAnalyzing && !linkData && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <View style={{ flex: 1 }}>
                    <PlainInput
                      value={url}
                      onChangeText={handleUrlChange}
                      onSubmitEditing={handleSubmit}
                      placeholder="https://"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      editable={!isAnalyzing}
                    />
                  </View>
                  {url && !isAnalyzing ? (
                    <Pressable onPress={() => handleUrlChange('')}>
                      <Ionicons name="close-circle" size={16} color={T.ink3} />
                    </Pressable>
                  ) : null}
                </View>

                {urlError ? (
                  <Text style={{ fontSize: 13, color: T.dead, marginBottom: 12 }}>{urlError}</Text>
                ) : null}
              </>
            )}

            {/* Fetched preview */}
            {linkData && (
              <View style={{ marginBottom: 18, borderWidth: 1.5, borderColor: T.violet, borderRadius: 12, shadowColor: T.violet, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.15, shadowRadius: 6, overflow: 'hidden' }}>
                <LinearGradient
                  colors={['#3B1D7A', '#7C3AED', '#C084FC']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 10 }}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: T.surface2, borderWidth: 1, borderColor: T.hairline, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: letterGradient(linkData.domain || '')[1] }}>
                      {(linkData.domain || '?').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.06 * 10, color: T.violetBright, fontFamily: MONO, fontWeight: '600', marginBottom: 2 }}>
                      {linkData.domain}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: T.ink }} numberOfLines={1}>
                      {linkData.title}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleUrlChange('')}
                    style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.08)', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  >
                    <Ionicons name="close" size={11} color={T.ink3} />
                  </Pressable>
                </LinearGradient>
              </View>
            )}

            {/* Ignore option */}
          <OptionCard
            title={t('addLink.ignoreThisLink')}
            description={t('addLink.ignoreDescription')}
            checked={ignored}
            onToggle={() => setIgnored(v => !v)}
          />

          {/* Remind Me section */}
          <OptionCard
            title={t('addLink.remindMe')}
            description={t('addLink.remindDescription')}
            checked={resurfaceEnabled}
            onToggle={() => setResurfaceEnabled(v => !v)}
          >
              <View style={{ flexDirection: 'column', gap: 10 }}>
            <RadioOption
              label={t('addLink.reminderOptions.tomorrow')}
              selected={reminderChoice === 'tomorrow'}
              onPress={() => setReminderChoice('tomorrow')}
            />
            <RadioOption
              label={t('addLink.reminderOptions.1week')}
              selected={reminderChoice === '1week'}
              onPress={() => setReminderChoice('1week')}
            />
            <RadioOption
              label={t('addLink.reminderOptions.1month')}
              selected={reminderChoice === '1month'}
              onPress={() => setReminderChoice('1month')}
            />
              </View>
            </OptionCard>

        <OptionCard
          title={t('addLink.justKeepIt')}
          description={t('addLink.justKeepDescription')}
          checked={!resurfaceEnabled}
          onToggle={() => setResurfaceEnabled(v => !v)}
        />

            {/* Tags */}
            <View style={{ marginTop: 18 }}>
              <FieldLabel icon="filter-outline" label={t('addLink.tags')} />
              <TagInput
                tags={tags}
                onChange={setTags}
                allTags={allTags}
                placeholder={t('components.tagInput.placeholder')}
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)}
              />
            </View>

            {/* Collection */}
            <View style={{ marginTop: 18 }}>
              <FieldLabel icon="file-tray-full-outline" label={t('addLink.collection')} />
              <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
            </View>

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
              <Pressable
                onPress={() => { clearAll(); router.back(); }}
                style={{ flex: 1, height: 52, borderRadius: 12, backgroundColor: T.surface, borderWidth: 1, borderColor: T.hairline, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 15, color: T.ink2, fontWeight: '600' }}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={handlePaste}
                disabled={isAnalyzing}
                style={{ flex: 1, height: 52, borderRadius: 12, backgroundColor: T.surface, borderWidth: 1, borderColor: T.hairline, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}
              >
                <Ionicons name="clipboard-outline" size={15} color={isAnalyzing ? T.ink3 : T.violetBright} />
                <Text style={{ fontSize: 15, color: isAnalyzing ? T.ink3 : T.violetBright, fontWeight: '600' }}>{t('addLink.paste')}</Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={!canSave}
                style={{ flex: 1, height: 52, borderRadius: 12, overflow: 'hidden', opacity: canSave ? 1 : 0.4 }}
              >
                {canSave ? (
                  <LinearGradient
                    colors={['#7C3AED', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}
                  >
                    <Ionicons name="add" size={15} color="#fff" />
                    <Text style={{ fontSize: 15, color: '#fff', fontWeight: '700' }}>{t('common.save')}</Text>
                  </LinearGradient>
                ) : (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: T.surface2 }}>
                    <Ionicons name="add" size={15} color={T.ink3} />
                    <Text style={{ fontSize: 15, color: T.ink3, fontWeight: '600' }}>{t('common.save')}</Text>
                  </View>
                )}
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Snackbar */}
      {snackMsg ? (
        <View style={{
          position: 'absolute',
          bottom: 24,
          left: 16,
          right: 16,
          backgroundColor: T.ink,
          borderRadius: 10,
          padding: 14,
          alignItems: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.15,
          shadowRadius: 8,
          elevation: 4,
        }}>
          <Text style={{ color: T.surface3, fontSize: 14, fontWeight: '500' }}>{snackMsg}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
