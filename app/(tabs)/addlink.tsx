import * as FileSystem from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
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
import { fetchOEmbed } from '../../utils/oEmbed';
import { getPlatform } from '../../utils/getPlatform';
import { N } from '../../constants/theme';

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

export default function AddLink() {
  const [url, setUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
  const [urlError, setUrlError] = useState('');
  const [isPendingAutoAnalysis, setIsPendingAutoAnalysis] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');

  const { sharedUrl } = useLocalSearchParams();
  const isMountedRef = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedSharedUrlRef = useRef<string | null>(null);

  const showSnack = (msg: string) => {
    setSnackMsg(msg);
    setTimeout(() => setSnackMsg(''), 3000);
  };

  const clearAll = useCallback(() => {
    setUrl('');
    setIsAnalyzing(false);
    setAutoSaveStatus('idle');
    setLinkData(null);
    setUrlError('');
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
    setAutoSaveStatus('idle');

    try {
      const { resolvedUrl, originalUrl } = await resolveUrl(validation.url!);
      const { status, isAuthGated } = await checkLinkStatus(resolvedUrl);

      if (status === 'dead') {
        setUrlError('This link appears to be dead. Please check the URL.');
        setIsAnalyzing(false);
        return;
      }

      if (isAuthGated) showSnack('Page requires login — saving anyway, preview may be limited.');

      let preview = { title: 'Link', description: '', image: null as string | null };
      let favicon: string | null = null;

      const oEmbed = await fetchOEmbed(resolvedUrl);
      if (oEmbed) {
        preview = {
          title: oEmbed.title || 'Link',
          description: oEmbed.author ? `by ${oEmbed.author}` : '',
          image: oEmbed.thumbnail,
        };
      } else {
        try {
          const result = await getLinkPreview(resolvedUrl, {
            timeout: 5000,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
            followRedirects: 'follow',
          });
          if ('title' in result) {
            preview = {
              title: result.title || 'Link',
              description: result.description || '',
              image: result.images?.[0] || null,
            };
            favicon = result.favicons?.[0] || null;
          }
        } catch { /* fallback */ }
      }

      if (!isMountedRef.current) return;

      const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
      const platformInfo = getPlatform(resolvedUrl);

      const newLinkData: Partial<Link> = {
        id: await generateLinkId(),
        title: preview.title,
        description: preview.description,
        url: resolvedUrl,
        originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
        status,
        domain,
        platform: platformInfo?.name,
        image: preview.image || undefined,
        favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
        createdAt: new Date().toISOString(),
      };

      setLinkData(newLinkData);
      setAutoSaveStatus('saving');

      timeoutRef.current = setTimeout(async () => {
        if (!isMountedRef.current) return;
        await handleSave(newLinkData as Link, true);
      }, 1000);
    } catch {
      if (!isMountedRef.current) return;
      setUrlError('Failed to analyze link. Please check the URL and try again.');
    } finally {
      if (isMountedRef.current) setIsAnalyzing(false);
    }
  };

  const handleSave = async (link: Link, isAuto = false) => {
    try {
      const fileUri = FileSystem.documentDirectory + 'links.json';
      let existing: Link[] = [];
      const info = await FileSystem.getInfoAsync(fileUri);
      if (info.exists) existing = JSON.parse(await FileSystem.readAsStringAsync(fileUri));

      if (existing.some(l => l.url === link.url)) {
        showSnack('This link already exists in your collection');
        setAutoSaveStatus('error');
        return;
      }

      existing.unshift(link);
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existing));

      if (isAuto) {
        setAutoSaveStatus('saved');
        setTimeout(() => { if (isMountedRef.current) { clearAll(); router.push('/(tabs)'); } }, 3000);
      } else {
        showSnack('Link saved!');
        clearAll();
        router.push('/(tabs)');
      }
    } catch {
      setAutoSaveStatus('error');
      showSnack('Failed to save link. Please try again.');
    }
  };

  const handleSubmit = () => {
    setIsPendingAutoAnalysis(false);
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    Keyboard.dismiss();
    if (url.trim()) analyzeUrl(url.trim());
  };

  const handleUrlChange = (text: string) => {
    setUrl(text);
    setUrlError('');
    setIsPendingAutoAnalysis(false);
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setAutoSaveStatus('idle');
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

  const previewDomain = url ? (url.match(/\/\/([^/]+)/) || [, ''])[1]?.replace('www.', '') : '';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => { clearAll(); router.push('/(tabs)'); }}
          style={styles.headerBtn}
        >
          <Ionicons name="close" size={14} color={N.inkMuted} />
          <Text style={styles.headerBtnText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New link</Text>
        <TouchableOpacity
          disabled={!canSave}
          onPress={() => canSave && handleSave(linkData as Link)}
          style={[styles.saveBtn, canSave ? styles.saveBtnActive : styles.saveBtnDisabled]}
        >
          <Text style={[styles.saveBtnText, canSave ? styles.saveBtnTextActive : styles.saveBtnTextDisabled]}>
            Save
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.body}>
          {/* Icon */}
          <View style={styles.iconBlock}>
            <Text style={styles.iconEmoji}>🔖</Text>
          </View>

          {/* URL input styled as a Notion title */}
          <View style={styles.urlSection}>
            <PropertyRow icon="link-outline" label="URL">
              <View style={styles.urlRow}>
                <TextInput
                  value={url}
                  onChangeText={handleUrlChange}
                  onSubmitEditing={handleSubmit}
                  placeholder="Paste or type a URL"
                  placeholderTextColor={N.inkFaint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[styles.urlInput, url ? styles.urlInputFilled : {}]}
                  editable={!isAnalyzing}
                />
                {isAnalyzing ? (
                  <ActivityIndicator size="small" color={N.accent} />
                ) : isPendingAutoAnalysis ? (
                  <Ionicons name="time-outline" size={16} color={N.inkMuted} />
                ) : url ? (
                  <TouchableOpacity onPress={handleSubmit}>
                    <Ionicons name="arrow-forward-circle" size={18} color={N.accent} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </PropertyRow>

            {urlError ? (
              <Text style={styles.errorText}>{urlError}</Text>
            ) : null}
          </View>

          {/* Preview properties after analysis */}
          {linkData && (
            <View style={styles.previewSection}>
              {/* Auto-save status */}
              {autoSaveStatus === 'saving' && (
                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={N.accent} />
                  <Text style={styles.statusText}>Saving…</Text>
                </View>
              )}
              {autoSaveStatus === 'saved' && (
                <View style={styles.statusRow}>
                  <Ionicons name="checkmark-circle" size={14} color={N.accent} />
                  <Text style={[styles.statusText, { color: N.accent }]}>Saved · navigating back…</Text>
                </View>
              )}
              {autoSaveStatus === 'error' && (
                <View style={styles.statusRow}>
                  <Ionicons name="alert-circle" size={14} color={N.danger} />
                  <Text style={[styles.statusText, { color: N.danger }]}>Save failed</Text>
                </View>
              )}

              {/* Fetched properties */}
              <View style={styles.fetchedProps}>
                <PropertyRow icon="document-text-outline" label="Title">
                  <Text style={styles.propValueText}>{linkData.title}</Text>
                </PropertyRow>
                <PropertyRow icon="globe-outline" label="Domain">
                  <Text style={styles.propValueText}>{linkData.domain || previewDomain || '—'}</Text>
                </PropertyRow>
                <PropertyRow icon="time-outline" label="Saved">
                  <Text style={styles.propValueText}>{today}</Text>
                </PropertyRow>
                {linkData.status === 'dead' && (
                  <PropertyRow icon="warning-outline" label="Status">
                    <Text style={[styles.propValueText, { color: N.danger }]}>Dead link</Text>
                  </PropertyRow>
                )}
              </View>
            </View>
          )}

          {/* Loading state */}
          {isAnalyzing && !linkData && (
            <View style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={N.accent} />
              <Text style={styles.loadingText}>Fetching link info…</Text>
            </View>
          )}
        </View>
      </ScrollView>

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
  container: { flex: 1, backgroundColor: N.bg },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerBtnText: { fontSize: 13, color: N.inkMuted, fontWeight: '500' },
  headerTitle: { fontSize: 13, color: N.ink, fontWeight: '600' },
  saveBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 4 },
  saveBtnActive: { backgroundColor: N.accent },
  saveBtnDisabled: { backgroundColor: N.panel },
  saveBtnText: { fontSize: 13, fontWeight: '600' },
  saveBtnTextActive: { color: '#fff' },
  saveBtnTextDisabled: { color: N.inkFaint },

  // Body
  scroll: { flex: 1 },
  body: { padding: 28 },

  // Icon
  iconBlock: {
    width: 56,
    height: 56,
    backgroundColor: N.panel,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  iconEmoji: { fontSize: 32 },

  // URL section
  urlSection: { marginBottom: 8 },
  urlRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  urlInput: {
    flex: 1,
    fontSize: 13,
    color: N.inkFaint,
    padding: 0,
    paddingVertical: 4,
  },
  urlInputFilled: { color: N.accent, textDecorationLine: 'underline' },
  errorText: { fontSize: 12, color: N.danger, marginTop: 4, marginLeft: 90 },

  // Property rows (shared with detail)
  propRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 4, minHeight: 28 },
  propLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 90,
    flexShrink: 0,
    gap: 6,
    paddingTop: 5,
    paddingRight: 4,
  },
  propLabel: { fontSize: 12, color: N.inkMuted },
  propValue: { flex: 1, minWidth: 0, paddingTop: 4 },
  propValueText: { fontSize: 13, color: N.ink },

  // Preview section
  previewSection: { marginTop: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  statusText: { fontSize: 12, color: N.inkMuted },
  fetchedProps: { borderTopWidth: 1, borderTopColor: N.rule, paddingTop: 8 },

  // Loading
  loadingBlock: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 20 },
  loadingText: { fontSize: 13, color: N.inkMuted },

  // Snackbar
  snack: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: N.ink,
    borderRadius: 6,
    padding: 12,
    alignItems: 'center',
  },
  snackText: { color: '#fff', fontSize: 13, fontWeight: '500' },
});
