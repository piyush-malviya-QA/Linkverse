import { saveLinkWithDuplicateCheck, getDistinctTags, waitForDb, getCollectionById, findByUrl } from '../../utils/db';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { getLinkPreview } from 'link-preview-js';
import { resolveUrl } from '../../utils/urlResolver';
import { checkLinkStatus } from '../../utils/linkChecker';
import { resolveDNSHost } from '../../utils/dnsResolver';
import { fetchOEmbed } from '../../utils/oEmbed';
import { getPlatform } from '../../utils/getPlatform';
import { N } from '../../constants/theme';
import { TagInput } from '../../components/TagInput';
import { CollectionPicker } from '../../components/CollectionPicker';
import { Tooltip } from '../../components/Tooltip';
import { prepareResurfaceOnSave } from '../../utils/resurfaceEngine';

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
  if (!isValid) return { isValid: false, error: 'Please enter a valid URL (e.g., example.com)' };
  return { isValid: true, url: formatted };
};

export default function AddLink() {
  const [url, setUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
  const [urlError, setUrlError] = useState('');
  const [isPendingAutoAnalysis, setIsPendingAutoAnalysis] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');
  const [ignored, setIgnored] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [resurfaceEnabled, setResurfaceEnabled] = useState(true);
  const [reminderChoice, setReminderChoice] = useState<'tomorrow' | '1week' | '1month'>('tomorrow');
  const [dbReady, setDbReady] = useState(false);

  const { sharedUrl } = useLocalSearchParams();
  const isMountedRef = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedSharedUrlRef = useRef<string | null>(null);

  useEffect(() => {
    waitForDb()
      .then(() => {
        setDbReady(true);
        return getDistinctTags();
      })
      .then(setAllTags)
      .catch(err => {
        console.error('[addlink] DB init failed:', err);
        setDbReady(true); // Still allow UI to render
      });
  }, []);

  const showSnack = (msg: string) => {
    setSnackMsg(msg);
    setTimeout(() => setSnackMsg(''), 3000);
  };

  const clearAll = useCallback(() => {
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
  }, []);

  const analyzeUrl = async (urlToAnalyze: string) => {
    const validation = validateUrl(urlToAnalyze);
    if (!validation.isValid) {
      setUrlError(validation.error || 'Invalid URL');
      setIsPendingAutoAnalysis(false);
      return;
    }

    setUrlError('');
    setIsPendingAutoAnalysis(false);
    setIsAnalyzing(true);

    try {
      if (!dbReady) {
        await waitForDb();
        setDbReady(true);
      }

      console.log('[analyzeUrl] ▶ input:', validation.url);

      const { resolvedUrl, originalUrl, isShortened } = await resolveUrl(validation.url!);
      console.log('[analyzeUrl] resolveUrl → resolvedUrl:', resolvedUrl, '| originalUrl:', originalUrl, '| isShortened:', isShortened);

      const existingByOriginal = await findByUrl(validation.url!);
      console.log('[analyzeUrl] findByUrl(original) →', existingByOriginal ? JSON.stringify(existingByOriginal) : 'null');
      if (existingByOriginal) {
        setUrlError('This link already exists in your collection');
        setIsAnalyzing(false);
        setTimeout(() => {
          clearAll();
          router.push('/(tabs)');
        }, 1500);
        return;
      }

      const existingByResolved = await findByUrl(resolvedUrl);
      console.log('[analyzeUrl] findByUrl(resolved) →', existingByResolved ? JSON.stringify(existingByResolved) : 'null');
      if (existingByResolved) {
        setUrlError('This link already exists in your collection');
        setIsAnalyzing(false);
        setTimeout(() => {
          clearAll();
          router.push('/(tabs)');
        }, 1500);
        return;
      }

      const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);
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

      if (!isMountedRef.current) return;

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

      setLinkData(newLinkData);
    } catch (e) {
      console.error('[analyzeUrl] ✗ error:', e);
      if (!isMountedRef.current) return;
      const errorMessage = e instanceof Error ? e.message : 'Unknown error';
      setUrlError(`Failed to analyze link: ${errorMessage}. Please check the URL and try again.`);
    } finally {
      if (isMountedRef.current) setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!linkData || !linkData.id) return;
    try {
      if (!dbReady) {
        await waitForDb();
        setDbReady(true);
      }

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
      router.push('/(tabs)');
    } catch (err) {
      console.error('[handleSave] error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      showSnack(`Failed to save link: ${errorMessage}`);
    }
  };

  const handleSubmit = () => {
    setIsPendingAutoAnalysis(false);
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    Keyboard.dismiss();
    if (url.trim()) analyzeUrl(url.trim());
  };

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text) {
      handleUrlChange(text.trim());
    }
  };

  const handleUrlChange = (text: string) => {
    setUrl(text);
    setUrlError('');
    setIsPendingAutoAnalysis(false);
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setLinkData(null);

    const trimmed = text.trim();
    if (trimmed && validator.isURL(trimmed, { protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true, allow_underscores: true })) {
      setIsPendingAutoAnalysis(true);
      timeoutRef.current = setTimeout(() => {
        setIsPendingAutoAnalysis(false);
        Keyboard.dismiss();
        analyzeUrl(trimmed);
      }, 800);
    }
  };

  useEffect(() => {
    if (sharedUrl && typeof sharedUrl === 'string' && sharedUrl !== processedSharedUrlRef.current) {
      processedSharedUrlRef.current = sharedUrl;
      setUrl(sharedUrl);
      sharedUrlTimeoutRef.current = setTimeout(() => analyzeUrl(sharedUrl), 500);
    }
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (sharedUrlTimeoutRef.current) clearTimeout(sharedUrlTimeoutRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUrl]);

  const canSave = !!linkData && !isAnalyzing;
  const today = new Date().toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
          <Text style={styles.heading} pointerEvents="none">Save a link</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.body}>
           {/* Heading */}
          
          {/* DB Loading Indicator */}
          {!dbReady && (
            <View style={styles.dbLoadingRow}>
              <ActivityIndicator size="small" color={N.accent} />
              <Text style={styles.dbLoadingText}>Initializing database...</Text>
            </View>
          )}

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
              editable={!isAnalyzing && dbReady}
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

          {/* Ignore checkbox */}
          <TouchableOpacity
            style={[styles.ignoreRow, !dbReady && styles.disabledRow]}
            onPress={() => dbReady && setIgnored(v => !v)}
            activeOpacity={dbReady ? 0.7 : 0.5}
            disabled={!dbReady}
          >
            <Ionicons
              name={ignored ? 'checkbox' : 'square-outline'}
              size={20}
              color={ignored ? '#2563eb' : '#9c9a94'}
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
          <View style={[styles.remindSection, !dbReady && styles.disabledRow]}>
            <View style={styles.remindHeader}>
              <Tooltip content="We'll bring this link back to you at the right time">
                <TouchableOpacity
                  style={styles.remindToggle}
                  onPress={() => dbReady && setResurfaceEnabled(v => !v)}
                  activeOpacity={dbReady ? 0.7 : 0.5}
                  disabled={!dbReady}
                >
                  <Ionicons
                    name={resurfaceEnabled ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={resurfaceEnabled ? N.accent : N.inkFaint}
                  />
                  <View style={styles.remindTextCol}>
                    <Text style={styles.remindLabel}>Remind me to read this</Text>
                    <Text style={styles.remindHint}>
                      We'll bring this link back at the right time
                    </Text>
                  </View>
                </TouchableOpacity>
              </Tooltip>
            </View>

            {resurfaceEnabled && dbReady && (
              <View style={styles.reminderPicker}>
                <Tooltip content="See this link again tomorrow">
                  <TouchableOpacity
                    style={[styles.reminderOption, reminderChoice === 'tomorrow' && styles.reminderOptionActive]}
                    onPress={() => setReminderChoice('tomorrow')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.reminderEmoji}>☀️</Text>
                    <Text style={[styles.reminderLabel, reminderChoice === 'tomorrow' && styles.reminderLabelActive]}>
                      Tomorrow
                    </Text>
                  </TouchableOpacity>
                </Tooltip>
                <Tooltip content="See this link again in 1 week">
                  <TouchableOpacity
                    style={[styles.reminderOption, reminderChoice === '1week' && styles.reminderOptionActive]}
                    onPress={() => setReminderChoice('1week')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.reminderEmoji}></Text>
                    <Text style={[styles.reminderLabel, reminderChoice === '1week' && styles.reminderLabelActive]}>
                      1 week
                    </Text>
                  </TouchableOpacity>
                </Tooltip>
                <Tooltip content="See this link again in 1 month">
                  <TouchableOpacity
                    style={[styles.reminderOption, reminderChoice === '1month' && styles.reminderOptionActive]}
                    onPress={() => setReminderChoice('1month')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.reminderEmoji}>🚩</Text>
                    <Text style={[styles.reminderLabel, reminderChoice === '1month' && styles.reminderLabelActive]}>
                      1 month
                    </Text>
                  </TouchableOpacity>
                </Tooltip>
              </View>
            )}

            <Tooltip content="Save this link without any reminders — it stays in your collection">
              <TouchableOpacity
                style={styles.justKeepRow}
                onPress={() => dbReady && setResurfaceEnabled(v => !v)}
                activeOpacity={dbReady ? 0.7 : 0.5}
                disabled={!dbReady}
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

          {/* Fetched preview */}
          {linkData && (
            <View style={styles.previewSection}>
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle} numberOfLines={2}>{linkData.title}</Text>
                {linkData.description ? (
                  <Text style={styles.previewDesc} numberOfLines={2}>{linkData.description}</Text>
                ) : null}
                <Text style={styles.previewDomain}>{linkData.domain}</Text>
                <Text style={styles.previewSaved}>Saved {today}</Text>
              </View>
            </View>
          )}

          {/* Collection */}
          <View style={styles.collectionSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="file-tray-full-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>Collection</Text>
            </View>
            {dbReady ? (
              <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
            ) : (
              <View style={styles.disabledField}>
                <Text style={styles.disabledFieldText}>Loading collections...</Text>
              </View>
            )}
          </View>

          {/* Tags */}
          <View style={styles.tagSection}>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="filter-outline" size={11} color={N.inkFaint} />
              <Text style={styles.sectionLabel}>Tags</Text>
            </View>
            {dbReady ? (
              <TagInput tags={tags} onChange={setTags} allTags={allTags} placeholder="Type a tag, hit Enter…" />
            ) : (
              <View style={styles.disabledField}>
                <Text style={styles.disabledFieldText}>Loading tags...</Text>
              </View>
            )}
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.saveBtn, canSave && dbReady ? styles.saveBtnActive : styles.saveBtnDisabled]}
              disabled={!canSave || !dbReady}
              onPress={() => canSave && dbReady && handleSave()}
            >
              <Text style={[styles.saveBtnText, canSave && dbReady ? styles.saveBtnTextActive : styles.saveBtnTextDisabled]}>
                Save
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={handlePaste} disabled={isAnalyzing || !dbReady}>
              <Text style={styles.actionBtnText}>Paste</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                if (url || tags.length > 0 || collectionId || linkData) clearAll();
                router.replace('/(tabs)');
              }}
              disabled={!dbReady}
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
  container: { flex: 1, backgroundColor: '#ffffff' },

  // Header
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e8e7e3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Body
  scroll: { flex: 1 },
  body: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 10 },

  // DB Loading
  dbLoadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, marginBottom: 8 },
  dbLoadingText: { fontSize: 13, color: N.inkMuted },

  // Heading block
  heading: { fontSize: 16, fontWeight: '700', color: '#2d2a26', letterSpacing: 0.5, position: 'absolute', left: 0, right: 0, textAlign: 'center' },

  // Input
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e8e7e3',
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
    color: '#2d2a26',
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
  disabledRow: {
    opacity: 0.5,
  },
  ignoreTextCol: { flex: 1 },
  ignoreLabel: { fontSize: 14, fontWeight: '600', color: '#2d2a26', marginBottom: 2 },
  ignoreHint: { fontSize: 12, color: '#9c9a94', lineHeight: 17 },

  // Remind Me section
  remindSection: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 12,
  },
  remindHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  remindToggle: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  remindTextCol: { flex: 1 },
  remindLabel: { fontSize: 14, fontWeight: '600', color: '#2d2a26', marginBottom: 2 },
  remindHint: { fontSize: 12, color: '#9c9a94', lineHeight: 17 },
  reminderPicker: {
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 30,
  },
  reminderOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: N.rule,
    backgroundColor: N.panel,
  },
  reminderOptionActive: {
    borderColor: N.accent,
    backgroundColor: N.accentSoft,
  },
  reminderEmoji: { fontSize: 16 },
  reminderLabel: { fontSize: 13, fontWeight: '600', color: N.inkMuted },
  reminderLabelActive: { color: N.accent },
  justKeepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingLeft: 0,
  },
  justKeepTextCol: { flex: 1 },
  justKeepLabel: { fontSize: 14, fontWeight: '600', color: '#2d2a26', marginBottom: 2 },
  justKeepHint: { fontSize: 12, color: '#9c9a94', lineHeight: 17 },

  // Buttons
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 18, justifyContent: 'flex-end' },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionBtnText: { fontSize: 13, color: '#2563eb', fontWeight: '600' },
  saveBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveBtnActive: { backgroundColor: '#2563eb' },
  saveBtnDisabled: { backgroundColor: '#e8e7e3' },
  saveBtnText: { fontSize: 13, fontWeight: '600' },
  saveBtnTextActive: { color: '#ffffff' },
  saveBtnTextDisabled: { color: '#9c9a94' },

  // Preview card
  previewSection: { marginTop: 28 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  statusText: { fontSize: 13, color: '#767468' },
  previewCard: {
    borderWidth: 1,
    borderColor: '#e8e7e3',
    borderRadius: 12,
    padding: 16,
    gap: 6,
    backgroundColor: '#faf9f7',
  },
  previewTitle: { fontSize: 16, fontWeight: '600', color: '#2d2a26', lineHeight: 22 },
  previewDesc: { fontSize: 14, color: '#767468', lineHeight: 20 },
  previewDomain: { fontSize: 12, color: '#9c9a94', marginTop: 6 },
  previewSaved: { fontSize: 12, color: '#9c9a94' },

  // Tag + Collection
  tagSection: { marginTop: 18 },
  collectionSection: { marginTop: 18 },
  disabledField: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: N.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: N.rule,
  },
  disabledFieldText: {
    fontSize: 13,
    color: N.inkFaint,
    fontStyle: 'italic',
  },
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
  loadingText: { fontSize: 14, color: '#767468' },

  // Snackbar
  snack: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: '#2d2a26',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  snackText: { color: '#ffffff', fontSize: 14, fontWeight: '500' },
});
