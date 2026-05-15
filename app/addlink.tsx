import { saveLinkWithDuplicateCheck, getDistinctTags, getCollectionById, findByUrl } from '../utils/db';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import validator from 'validator';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { getLinkPreview } from 'link-preview-js';
import { resolveUrl } from '../utils/urlResolver';
import { checkLinkStatus } from '../utils/linkChecker';
import { resolveDNSHost } from '../utils/dnsResolver';
import { fetchOEmbed } from '../utils/oEmbed';
import { getPlatform } from '../utils/getPlatform';
import { N } from '../constants/theme';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { Tooltip } from '../components/Tooltip';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { extractUrl } from '../utils/urlExtractor';
import { useResponsiveSize } from '../utils/responsive';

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

      const { resolvedUrl, originalUrl, isShortened } = await resolveUrl(validation.url!);
      if (!isMountedRef.current) return;
      console.log('[analyzeUrl] resolveUrl → resolvedUrl:', resolvedUrl, '| originalUrl:', originalUrl, '| isShortened:', isShortened);

      const [existingByOriginal, existingByResolved] = await Promise.all([
        findByUrl(validation.url!),
        findByUrl(resolvedUrl),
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

      const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);
      if (!isMountedRef.current) return;
      console.log('[checkLinkStatus] status:', status, '| authGated:', isAuthGated);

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
      const oEmbed = await fetchOEmbed(resolvedUrl);
      if (oEmbed) {
        console.log('[oEmbed] ✓ provider:', oEmbed.provider, '| title:', oEmbed.title, '| author:', oEmbed.author, '| thumbnail:', oEmbed.thumbnail);
        oEmbedAuthor = oEmbed.author;
        preview = {
          title: oEmbed.title || 'Link',
          description: '',
          image: oEmbed.thumbnail,
        };
      } else {
        console.log('[oEmbed] ✗ no provider matched — falling back to link-preview-js');
        try {
          const previewTimeout = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('preview timeout')), 15000)
          );
          const result = await Promise.race([
            getLinkPreview(resolvedUrl, {
              timeout: 15000,
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              },
              followRedirects: 'follow',
              resolveDNSHost,
            }),
            previewTimeout,
          ]);
          if ('title' in result) {
            console.log('[link-preview-js] ✓ title:', result.title, '| description:', result.description, '| images:', result.images, '| favicons:', result.favicons);
            const isSubstackNote = /substack\.com\/@[^/]+\/note\//.test(resolvedUrl);
            const firstDescLine = result.description?.split('\n').find(l => l.trim()) || '';
            preview = {
              title: isSubstackNote && firstDescLine ? firstDescLine : (result.title || 'Link'),
              description: result.description || '',
              image: result.images?.[0] || null,
            };
            favicon = result.favicons?.[0] || null;
          } else {
            console.log('[link-preview-js] result has no title:', JSON.stringify(result));
          }
        } catch (e) {
          console.warn('[link-preview-js] ✗ failed:', e);
        }
      }

      const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
      const platformInfo = getPlatform(resolvedUrl);
      console.log('[platform] domain:', domain, '| platform:', platformInfo?.name ?? 'none');

      const newLinkData: Partial<Link> = {
        id: await generateLinkId(),
        title: preview.title,
        description: preview.description,
        author: oEmbedAuthor ?? undefined,
        url: resolvedUrl,
        originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
        status,
        domain,
        platform: platformInfo?.name,
        platformIcon: platformInfo?.icon,
        image: preview.image || undefined,
        favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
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
  const today = useMemo(() => new Date().toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  }), [linkData]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header} onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}>
          <Text style={styles.heading} pointerEvents="none">Save a link</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
      >
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.body}>
           {/* Heading */}
          
          {/* URL Input */}
          <View style={[styles.inputWrapper, urlError ? styles.inputWrapperError : null]}>
            {isAnalyzing ? (
              <ActivityIndicator size="small" color={N.accent} style={styles.inputIcon} />
            ) : (
              <Ionicons name="link-outline" size={16} color={N.inkFaint} style={styles.inputIcon} />
            )}
            <TextInput
              value={url}
              onChangeText={handleUrlChange}
              onSubmitEditing={handleSubmit}
              placeholder="https://"
              placeholderTextColor={N.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.urlInput}
              editable={!isAnalyzing}
            />
            {url && !isAnalyzing ? (
              <TouchableOpacity onPress={() => handleUrlChange('')}>
                <Ionicons name="close-circle" size={16} color={N.inkFaint} />
              </TouchableOpacity>
            ) : null}
          </View>

          {urlError ? (
            <Text style={styles.errorText}>{urlError}</Text>
          ) : null}

          {/* Fetched preview */}
          {linkData && (
            <View style={styles.previewSection}>
              <View style={styles.previewCard}>
                {linkData.image ? (
                  <Image
                    source={{ uri: linkData.image }}
                    style={styles.previewThumb}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={styles.previewContent}>
                  <Text style={styles.previewTitle} numberOfLines={2}>{linkData.title}</Text>
                  {linkData.description ? (
                    <Text style={styles.previewDesc} numberOfLines={2}>{linkData.description}</Text>
                  ) : null}
                  <Text style={styles.previewDomain}>{linkData.domain}</Text>
                  <Text style={styles.previewSaved}>Saved {today}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Ignore checkbox */}
          <TouchableOpacity
            style={styles.ignoreRow}
            onPress={() => setIgnored(v => !v)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={ignored ? 'checkbox' : 'square-outline'}
              size={20}
              color={ignored ? N.accent : N.inkFaint}
            />
            <View style={styles.ignoreTextCol}>
              <Text style={styles.ignoreLabel}>Ignore this link</Text>
              <Text style={styles.ignoreHint}>
                For internal/private URLs (dashboards, localhost) that will always
                appear dead to an external checker. Dead link checks will be skipped.
              </Text>
            </View>
          </TouchableOpacity>

{/* Remind Me section */}
              <View style={styles.remindSection}>
                <Tooltip content="We'll bring this link back to you at the right time">
                  <TouchableOpacity
                    style={styles.remindToggle}
                    onPress={() => setResurfaceEnabled(v => !v)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={resurfaceEnabled ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={resurfaceEnabled ? N.accent : N.inkFaint}
                    />
                    <View style={styles.remindTextCol}>
                      <Text style={styles.remindLabel}>Remind me to read this</Text>
                      <Text style={styles.remindHint}>
                        We&apos;ll bring this link back at the right time
                      </Text>
                    </View>
                  </TouchableOpacity>
                </Tooltip>

                {resurfaceEnabled && (
                  <View style={styles.reminderPicker}>
                    {([
                      { key: 'tomorrow', emoji: '☀️', label: 'Tomorrow' },
                      { key: '1week',    emoji: '📅', label: '1 week' },
                      { key: '1month',   emoji: '🚩', label: '1 month' },
                    ] as const).map(({ key, emoji, label }) => (
                      <TouchableOpacity
                        key={key}
                        style={styles.reminderOption}
                        onPress={() => setReminderChoice(key)}
                        activeOpacity={0.7}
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
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <Tooltip content="Save this link without any reminders — it stays in your collection">
                  <TouchableOpacity
                    style={styles.justKeepRow}
                    onPress={() => setResurfaceEnabled(v => !v)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={!resurfaceEnabled ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={!resurfaceEnabled ? N.accent : N.inkFaint}
                    />
                    <View style={styles.justKeepTextCol}>
                      <Text style={styles.justKeepLabel}>Just keep it</Text>
                      <Text style={styles.justKeepHint}>
                        Save without reminders — stays in your collection
                      </Text>
                    </View>
                  </TouchableOpacity>
                </Tooltip>
              </View>


          {/* Collection */}
          <View style={styles.collectionSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="file-tray-full-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>Collection</Text>
            </View>
            <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
          </View>

          {/* Tags */}
          <View style={styles.tagSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="filter-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>Tags</Text>
            </View>
            <TagInput
              tags={tags}
              onChange={setTags}
              allTags={allTags}
              placeholder="Type a tag, hit Enter…"
              onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)}
            />
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.saveBtn, canSave ? styles.saveBtnActive : styles.saveBtnDisabled]}
              disabled={!canSave}
              onPress={() => canSave && handleSave()}
            >
              <Text style={[styles.saveBtnText, canSave ? styles.saveBtnTextActive : styles.saveBtnTextDisabled]}>
                Save
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={handlePaste} disabled={isAnalyzing}>
              <Text style={styles.actionBtnText}>Paste</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                if (url || tags.length > 0 || collectionId || linkData) clearAll();
                router.back();
              }}
            >
              <Text style={styles.actionBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {/* Loading state */}
          {isAnalyzing && !linkData && (
            <View style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={N.accent} />
              <Text style={styles.loadingText}>Fetching link info…</Text>
            </View>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Snackbar */}
      {snackMsg ? (
        <View style={styles.snack}>
          <Text style={styles.snackText}>{snackMsg}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },

  // Header
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Body
  scroll: { flex: 1 },
  body: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 10 },

  // Heading block
  heading: { fontSize: 16, fontWeight: '700', color: N.ink, letterSpacing: 0.5, position: 'absolute', left: 0, right: 0, textAlign: 'center' },

  // Input
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: N.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#faf9f7',
    gap: 10,
    marginBottom: 6,
  },
  inputWrapperError: { borderColor: '#dc2626' },
  inputIcon: { flexShrink: 0 },
  urlInput: {
    flex: 1,
    fontSize: 16,
    color: N.ink,
    padding: 0,
  },
  errorText: { fontSize: 13, color: '#dc2626', marginBottom: 12 },

  // Ignore checkbox
  ignoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  ignoreTextCol: { flex: 1 },
  ignoreLabel: { fontSize: 14, fontWeight: '600', color: N.ink, marginBottom: 2 },
  ignoreHint: { fontSize: 12, color: N.inkFaint, lineHeight: 17 },

  // Remind Me section
  remindSection: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 12,
  },
  remindHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  remindToggle: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  remindTextCol: { flex: 1 },
  remindLabel: { fontSize: 14, fontWeight: '600', color: N.ink, marginBottom: 2 },
  remindHint: { fontSize: 12, color: N.inkFaint, lineHeight: 17 },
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
  justKeepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  justKeepTextCol: { flex: 1 },
  justKeepLabel: { fontSize: 14, fontWeight: '600', color: N.ink, marginBottom: 2 },
  justKeepHint: { fontSize: 12, color: N.inkFaint, lineHeight: 17 },

  // Buttons
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 18, justifyContent: 'flex-end' },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionBtnText: { fontSize: 13, color: N.accent, fontWeight: '600' },
  saveBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveBtnActive: { backgroundColor: N.accent },
  saveBtnDisabled: { backgroundColor: N.border },
  saveBtnText: { fontSize: 13, fontWeight: '600' },
  saveBtnTextActive: { color: N.surface },
  saveBtnTextDisabled: { color: N.inkFaint },

  // Preview card
  previewSection: { marginTop: 10 },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: N.border,
    borderRadius: 12,
    padding: 16,
    gap: 12,
    backgroundColor: '#faf9f7',
  },
  previewThumb: {
    width: 64,
    height: 64,
    borderRadius: 8,
    flexShrink: 0,
  },
  previewContent: {
    flex: 1,
    gap: 6,
  },
  previewTitle: { fontSize: 16, fontWeight: '600', color: N.ink, lineHeight: 22, marginTop: 4, marginBottom: 4 },
  previewDesc: { fontSize: 14, color: N.inkMuted, lineHeight: 20 },
  previewDomain: { fontSize: 12, color: N.inkFaint, marginTop: 6 },
  previewSaved: { fontSize: 12, color: N.inkFaint },

  // Tag + Collection
  tagSection: { marginTop: 18 },
  collectionSection: { marginTop: 18 },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: N.inkFaint,
    letterSpacing: 0.4,
    textTransform: 'uppercase' as any,
  },

  // Loading
  loadingBlock: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 22, marginTop: 14 },
  loadingText: { fontSize: 14, color: N.inkMuted },

  // Snackbar
  snack: {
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
  },
  snackText: { color: N.surface, fontSize: 14, fontWeight: '500' },
});
