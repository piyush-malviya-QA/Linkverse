import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ShareModule from '../modules/share-module';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import validator from 'validator';
import { getLinkPreview } from 'link-preview-js';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { resolveUrl } from '../utils/urlResolver';
import { checkLinkStatus } from '../utils/linkChecker';
import { resolveDNSHost } from '../utils/dnsResolver';
import { fetchOEmbed } from '../utils/oEmbed';
import { getPlatform } from '../utils/getPlatform';
import { saveLinkWithDuplicateCheck, getDistinctTags, waitForDb, getCollectionById, findByUrl } from '../utils/db';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { N } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import { minimizeApp } from '../utils/minimizeApp';
import { prepareResurfaceOnSave } from '../utils/resurfaceEngine';
import { Tooltip } from '../components/Tooltip';

type Phase = 'idle' | 'analyzing' | 'ready' | 'saving';

interface QuickSaveProps {
  sharedUrl: string;
  standalone?: boolean;
}

export function QuickSaveCore({ sharedUrl, standalone }: QuickSaveProps) {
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
        setError('Invalid URL');
        setPhase('idle');
        return;
      }

      const { resolvedUrl, originalUrl, isShortened } = await resolveUrl(formatted);
      console.log('[quicksave analyze] resolveUrl → resolvedUrl:', resolvedUrl, '| originalUrl:', originalUrl, '| isShortened:', isShortened);

      const existing = await findByUrl(formatted);
      console.log('[quicksave analyze] findByUrl(original) →', existing ? JSON.stringify(existing) : 'null');
      if (existing) {
        setError('Already saved');
        setPhase('idle');
        return;
      }

      const existingResolved = await findByUrl(resolvedUrl);
      console.log('[quicksave analyze] findByUrl(resolved) →', existingResolved ? JSON.stringify(existingResolved) : 'null');
      if (existingResolved) {
        setError('Already saved');
        setPhase('idle');
        return;
      }

      const { status, httpStatus, isAuthGated } = await checkLinkStatus(resolvedUrl);
      console.log('[quicksave analyze] checkLinkStatus → status:', status, '| httpStatus:', httpStatus, '| isAuthGated:', isAuthGated);
      // Note: dead-link status is recorded on the saved row; the daily
      // background checker honors the `ignored` flag to skip re-checks.
      // Quick Save itself does not gate on `ignored`, so toggling that
      // checkbox never re-runs analyze.

      let pTitle = 'Link';
      let pDesc = '';
      let pImage: string | null = null;
      let favicon: string | null = null;
      let oEmbedAuthor: string | null = null;

      const oEmbed = await fetchOEmbed(resolvedUrl);
      if (oEmbed) {
        console.log('[quicksave analyze] oEmbed → provider:', oEmbed.provider, '| title:', oEmbed.title, '| author:', oEmbed.author, '| thumbnail:', oEmbed.thumbnail);
        oEmbedAuthor = oEmbed.author;
        pTitle = oEmbed.title || 'Link';
        pImage = oEmbed.thumbnail;
      } else {
        console.log('[quicksave analyze] oEmbed → no provider matched, falling back to link-preview-js');
        try {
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
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('timeout')), 15000)
            ),
          ]);
          if ('title' in result) {
            console.log('[quicksave analyze] link-preview-js → title:', result.title, '| description:', result.description, '| images:', result.images, '| favicons:', result.favicons);
            pTitle = result.title || 'Link';
            pDesc = result.description || '';
            pImage = result.images?.[0] || null;
            favicon = result.favicons?.[0] || null;
          } else {
            console.log('[quicksave analyze] link-preview-js → no title in result:', JSON.stringify(result));
          }
        } catch (e) {
          console.warn('[quicksave analyze] link-preview-js failed:', e);
        }
      }

      if (!isMountedRef.current) return;

      const domain = new URL(resolvedUrl).hostname.replace(/^www\./, '');
      const platformInfo = getPlatform(resolvedUrl);
      console.log('[quicksave analyze] platform → domain:', domain, '| platform:', platformInfo?.name ?? 'none');

      const previewData: Partial<Link> = {
        id: await generateLinkId(),
        title: pTitle,
        description: pDesc,
        author: oEmbedAuthor ?? undefined,
        url: resolvedUrl,
        originalUrl: originalUrl !== resolvedUrl ? originalUrl : undefined,
        status: isAuthGated ? 'unknown' : status,
        domain,
        platform: platformInfo?.name,
        platformIcon: platformInfo?.icon,
        image: pImage || undefined,
        favicon: favicon || `https://icons.duckduckgo.com/ip3/${domain}.ico`,
        createdAt: new Date().toISOString(),
      };
      console.log('[quicksave analyze] ◀ final data:', JSON.stringify(previewData, null, 2));

      setPreview(previewData);
      setPhase('ready');
    } catch (e) {
      console.error('[quicksave analyze] ✗ error:', e);
      if (isMountedRef.current) {
        setError('Failed to analyze');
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUrl]);

  useEffect(() => {
    if (error === 'Already saved') {
      showSnack('This link is already saved');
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
          showSnack('Selected collection no longer exists');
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
        showSnack('This link already exists');
        setPhase('ready');
        return;
      }

      if (!result.success) {
        showSnack('Failed to save link');
        setPhase('ready');
        return;
      }

      showSnack('Link saved!');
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
      showSnack('Failed to save');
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
        <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
          <Ionicons name="close" size={20} color={N.inkMuted} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Quick Save</Text>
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
            <View style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={N.accent} />
              <Text style={styles.loadingText}>Fetching link info…</Text>
            </View>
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
                For internal/private URLs that will always appear dead
              </Text>
            </View>
          </TouchableOpacity>

          {preview && (
            <>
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

              {/* Tags */}
              <Text style={styles.sectionLabel}>Tags</Text>
              <TagInput tags={tags} onChange={setTags} allTags={allTags} placeholder="Add tag…" onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)} />

              {/* Collection */}
              <Text style={styles.sectionLabel}>Collection</Text>
              <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />

              {/* Save */}
              <TouchableOpacity
                style={[styles.saveBtn, phase === 'saving' && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={phase === 'saving'}
                activeOpacity={0.85}
              >
                {phase === 'saving' ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Link</Text>
                )}
              </TouchableOpacity>
            </>
          )}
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

  loadingBlock: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 22 },
  loadingText: { fontSize: 14, color: N.inkMuted },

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

  ignoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  ignoreTextCol: { flex: 1 },
  ignoreLabel: { fontSize: 14, fontWeight: '600', color: N.ink, marginBottom: 2 },
  ignoreHint: { fontSize: 12, color: N.inkMuted, lineHeight: 17 },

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
    fontSize: 13,
    fontWeight: '600',
    color: N.inkMuted,
    letterSpacing: 0.3,
    textTransform: 'uppercase' as any,
  },

  // Remind Me section
  remindSection: { gap: 12 },
  remindToggle: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  remindTextCol: { flex: 1 },
  remindLabel: { fontSize: 14, fontWeight: '600', color: N.ink, marginBottom: 2 },
  remindHint: { fontSize: 12, color: N.inkMuted, lineHeight: 17 },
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
  justKeepHint: { fontSize: 12, color: N.inkMuted, lineHeight: 17 },

  saveBtn: {
    backgroundColor: N.accent,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: N.surface, fontSize: 16, fontWeight: '600' },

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
  snackText: { color: N.surface, fontSize: 14, fontWeight: '500' },
});
