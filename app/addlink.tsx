import { saveLinkWithDuplicateCheck, getDistinctTags, getCollectionById, findByUrl } from '../utils/db';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { scheduleLinkReminder } from '../utils/notificationScheduler';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { fetchLinkMetadata } from '../utils/linkPreview';
import { resolveUrl } from '../utils/urlResolver';
import { fetchOEmbed } from '../utils/oEmbed';
import { getPlatform } from '../utils/getPlatform';
import { N, letterColor, MONO } from '../constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { extractUrl } from '../utils/urlExtractor';
import { useResponsiveSize } from '../utils/responsive';
import { cleanUrl } from '../utils/urlCleaner';
import { getValidThumbnail, getFallbackThumbnail, isSvgUrl } from '../utils/imageValidator';
import NavBar from '../components/NavBar';
import OptionCard from '../components/OptionCard';
import RadioOption from '../components/RadioOption';
import FieldLabel from '../components/FieldLabel';
import PlainInput from '../components/PlainInput';

const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
  if (!input?.trim()) return { isValid: false, error: 'Please enter a URL' };
  let formatted = input.trim();
  if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
    formatted = 'https://' + formatted;
  }
  const isValid = validator.isURL(formatted, {
    protocols: ['http', 'https'],
    require_protocol: true,
    require_host: true,
    require_valid_protocol: true,
  });
  if (isValid) return { isValid: true, url: formatted };

  const extracted = extractUrl(input.trim());
  if (extracted) {
    let extFormatted = extracted;
    if (!extFormatted.startsWith('http://') && !extFormatted.startsWith('https://')) {
      extFormatted = 'https://' + extFormatted;
    }
    if (validator.isURL(extFormatted, { protocols: ['http', 'https'], require_protocol: true, require_host: true, require_valid_protocol: true })) {
      return { isValid: true, url: extFormatted };
    }
  }

  return { isValid: false, error: 'Please enter a valid URL (e.g., example.com)' };
};

export default function AddLink() {
  const [url, setUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
  const [urlError, setUrlError] = useState('');
  const [snackMsg, setSnackMsg] = useState('');
  const [ignored, setIgnored] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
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
    })();
  }, []);
  const { insets } = useResponsiveSize();

  const { sharedUrl } = useLocalSearchParams();
  const scrollRef = useRef<ScrollView>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedSharedUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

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
    setCollectionId(null);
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
      setUrlError(validation.error || 'Invalid URL');
      return;
    }

    setUrlError('');
    setIsAnalyzing(true);

    try {
      console.log('[analyzeUrl] ▶ input:', validation.url);

      const cleanedUrl = cleanUrl(validation.url!);
      console.log('[analyzeUrl] cleanedUrl:', cleanedUrl);

      const { resolvedUrl, originalUrl, isShortened, status, isAuthGated } = await resolveUrl(cleanedUrl);
      if (!isMountedRef.current) return;
      console.log('[analyzeUrl] resolveUrl → resolvedUrl:', resolvedUrl, '| originalUrl:', originalUrl, '| isShortened:', isShortened, '| status:', status, '| isAuthGated:', isAuthGated);

      const cleanedResolved = cleanUrl(resolvedUrl);
      console.log('[analyzeUrl] cleanedResolved:', cleanedResolved);

      const [existingByOriginal, existingByResolved, oEmbed] = await Promise.all([
        findByUrl(cleanedUrl),
        findByUrl(cleanedResolved),
        fetchOEmbed(cleanedResolved),
      ]);
      if (existingByOriginal || existingByResolved) {
        setUrlError('This link already exists in your collection');
        setIsAnalyzing(false);
        setTimeout(() => {
          clearAll();
          router.back();
        }, 1500);
        return;
      }

      console.log('[analyzeUrl] status:', status, '| authGated:', isAuthGated);

      if (status === 'dead') {
        if (!ignored) {
          setUrlError('This link appears to be dead. Please check the URL.');
          setIsAnalyzing(false);
          return;
        }
        showSnack('Link is dead — saving with ignore flag. Dead link checks will be skipped.');
      }

      if (isAuthGated) showSnack('Page requires login — saving anyway, preview may be limited.');

      let preview = { title: 'Link', description: '', image: null as string | null };
      let favicon: string | null = null;

      let oEmbedAuthor: string | null = null;
      if (oEmbed) {
        console.log('[oEmbed] ✓ provider:', oEmbed.provider, '| title:', oEmbed.title, '| author:', oEmbed.author, '| thumbnail:', oEmbed.thumbnail);
        oEmbedAuthor = oEmbed.author;
        preview = {
          title: oEmbed.title || 'Link',
          description: '',
          image: oEmbed.thumbnail,
        };
      } else {
        console.log('[oEmbed] ✗ no provider matched — falling back to streaming parser');
        try {
          const result = await fetchLinkMetadata(cleanedResolved);
          console.log('[linkPreview] ✓ title:', result.title, '| description:', result.description, '| images:', result.images, '| favicons:', result.favicons);
          const isSubstackNote = /substack\.com\/@[^/]+\/note\//.test(cleanedResolved);
          const firstDescLine = result.description?.split('\n').find(l => l.trim()) || '';
          preview = {
            title: isSubstackNote && firstDescLine ? firstDescLine : (result.title || 'Link'),
            description: result.description || '',
            image: result.images?.[0] || null,
          };
          favicon = result.favicons?.[0] || null;
        } catch (e) {
          console.warn('[linkPreview] ✗ failed:', e);
        }
      }

      let domain = 'unknown';
      try {
        domain = new URL(cleanedResolved).hostname.replace(/^www\./, '');
      } catch (e) {
        console.warn('[analyzeUrl] failed to extract domain from:', cleanedResolved, e);
        domain = new URL(cleanedUrl).hostname.replace(/^www\./, '');
      }
      const platformInfo = getPlatform(cleanedResolved);
      console.log('[platform] domain:', domain, '| platform:', platformInfo?.name ?? 'none');

      const validImage = getValidThumbnail(preview.image, domain);
      const finalImage = validImage || undefined;
      const finalFavicon = (favicon && !isSvgUrl(favicon)) ? favicon : getFallbackThumbnail(domain);
      console.log('[analyzeUrl] thumbnail → validImage:', validImage ?? 'none (using fallback)', '| favicon:', finalFavicon);

      const newLinkData: Partial<Link> = {
        id: await generateLinkId(),
        title: preview.title,
        description: preview.description,
        author: oEmbedAuthor ?? undefined,
        url: cleanedResolved,
        originalUrl: originalUrl !== cleanedResolved ? originalUrl : undefined,
        status,
        domain,
        platform: platformInfo?.name,
        platformIcon: platformInfo?.icon,
        image: finalImage,
        favicon: finalFavicon,
        createdAt: new Date().toISOString(),
        ignored,
      };
      console.log('[analyzeUrl]  final data:', JSON.stringify(newLinkData, null, 2));

      if (!isMountedRef.current) return;
      setLinkData(newLinkData);
    } catch (e) {
      console.error('[analyzeUrl] ✗ error:', e);
      const errorMessage = e instanceof Error ? e.message : 'Unknown error';
      setUrlError(`Failed to analyze link: ${errorMessage}. Please check the URL and try again.`);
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
          showSnack('Selected collection no longer exists');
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
        title: linkData.title || 'Link',
        description: linkData.description || '',
        domain: linkData.domain || '',
        platform: linkData.platform,
        platformIcon: linkData.platformIcon,
        image: linkData.image,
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
        showSnack('This link already exists in your collection');
        return;
      }

      if (!result.success) {
        showSnack('Failed to save link');
        return;
      }

      showSnack('Link saved!');
      if (resurfaceEnabled && linkToSave.resurfaceEnabled && linkToSave.nextResurfaceAt) {
        scheduleLinkReminder(linkToSave).catch(() => {});
      }
      clearAll();
      router.back();
    } catch (err) {
      console.error('[handleSave] error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      showSnack(`Failed to save link: ${errorMessage}`);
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
        })) {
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
    });

    if (directCheck) {
      timeoutRef.current = setTimeout(() => {
        Keyboard.dismiss();
        analyzeUrl(trimmed);
      }, 800);
      return;
    }

    const extracted = extractUrl(trimmed);
    if (extracted) {
      const formattedExtracted = extracted.startsWith('http') ? extracted : 'https://' + extracted;
      if (validator.isURL(formattedExtracted, { protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true, allow_underscores: true })) {
        setUrl(formattedExtracted);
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
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <View onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}>
        <NavBar title="Add Link" />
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
          <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 10 }}>
            {/* Loading state */}
            {isAnalyzing && !linkData && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 22, marginTop: 14 }}>
                <ActivityIndicator size="small" color={N.accent} />
                <Text style={{ fontSize: 14, color: N.inkMuted }}>Fetching link info…</Text>
              </View>
            )}

            {/* URL Input */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              {isAnalyzing ? (
                <ActivityIndicator size="small" color={N.accent} style={{ flexShrink: 0 }} />
              ) : (
                <Ionicons name="link-outline" size={16} color={N.inkFaint} style={{ flexShrink: 0 }} />
              )}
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
                  <Ionicons name="close-circle" size={16} color={N.inkFaint} />
                </Pressable>
              ) : null}
            </View>

            {urlError ? (
              <Text style={{ fontSize: 13, color: N.red, marginBottom: 12 }}>{urlError}</Text>
            ) : null}

            {/* Fetched preview */}
            {linkData && (
              <View style={{ marginBottom: 18, borderWidth: 1.5, borderColor: N.accent, borderRadius: 12, shadowColor: N.accent, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.15, shadowRadius: 6, overflow: 'hidden' }}>
                <LinearGradient
                  colors={['#EEF0FB', '#F5E0E9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 10 }}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: N.canvas, borderWidth: 1, borderColor: N.line2, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: letterColor(linkData.domain || '').fg }}>
                      {(linkData.domain || '?').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.06 * 10, color: N.accentText, fontFamily: MONO, fontWeight: '600', marginBottom: 2 }}>
                      {linkData.domain}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: N.text }} numberOfLines={1}>
                      {linkData.title}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleUrlChange('')}
                    style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.08)', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  >
                    <Ionicons name="close" size={11} color={N.text2} />
                  </Pressable>
                </LinearGradient>
              </View>
            )}

            {/* Ignore option */}
            <OptionCard
              title="Ignore this link"
              description="For internal/private URLs (dashboards, localhost) that will always appear dead to an external checker. Dead link checks will be skipped."
              checked={ignored}
              onToggle={() => setIgnored(v => !v)}
            />

            {/* Remind Me section */}
            <OptionCard
              title="Remind me to read this"
              description="We'll bring this link back at the right time"
              checked={resurfaceEnabled}
              onToggle={() => setResurfaceEnabled(v => !v)}
            >
              <View style={{ flexDirection: 'column', gap: 10 }}>
                <RadioOption
                  label="🌤  Tomorrow"
                  selected={reminderChoice === 'tomorrow'}
                  onPress={() => setReminderChoice('tomorrow')}
                />
                <RadioOption
                  label="📅  1 week"
                  selected={reminderChoice === '1week'}
                  onPress={() => setReminderChoice('1week')}
                />
                <RadioOption
                  label="▶  1 month"
                  selected={reminderChoice === '1month'}
                  onPress={() => setReminderChoice('1month')}
                />
              </View>
            </OptionCard>

            <OptionCard
              title="Just keep it"
              description="Save without reminders — stays in your collection"
              checked={!resurfaceEnabled}
              onToggle={() => setResurfaceEnabled(v => !v)}
            />

            {/* Tags */}
            <View style={{ marginTop: 18 }}>
              <FieldLabel icon="filter-outline" label="Tags" />
              <TagInput
                tags={tags}
                onChange={setTags}
                allTags={allTags}
                placeholder="Type a tag, hit Enter…"
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)}
              />
            </View>

            {/* Collection */}
            <View style={{ marginTop: 18 }}>
              <FieldLabel icon="file-tray-full-outline" label="Collection" />
              <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
            </View>

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
              <Pressable
                onPress={() => { clearAll(); router.back(); }}
                style={{ flex: 1, height: 52, borderRadius: 12, backgroundColor: N.panel, borderWidth: 1, borderColor: N.line2, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 15, color: N.text2, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handlePaste}
                disabled={isAnalyzing}
                style={{ flex: 1, height: 52, borderRadius: 12, backgroundColor: N.panel, borderWidth: 1, borderColor: N.line2, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}
              >
                <Ionicons name="clipboard-outline" size={15} color={isAnalyzing ? N.faint : N.accent} />
                <Text style={{ fontSize: 15, color: isAnalyzing ? N.faint : N.accent, fontWeight: '600' }}>Paste</Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={!canSave}
                style={{
                  flex: 1,
                  height: 52,
                  borderRadius: 12,
                  backgroundColor: canSave ? N.accent : N.panel2,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 6,
                }}
              >
                <Ionicons name="add" size={15} color={canSave ? '#fff' : N.faint} />
                <Text style={{ fontSize: 15, color: canSave ? '#fff' : N.faint, fontWeight: '600' }}>Save</Text>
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
          backgroundColor: N.ink,
          borderRadius: 10,
          padding: 14,
          alignItems: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.15,
          shadowRadius: 8,
          elevation: 4,
        }}>
          <Text style={{ color: N.bg, fontSize: 14, fontWeight: '500' }}>{snackMsg}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
