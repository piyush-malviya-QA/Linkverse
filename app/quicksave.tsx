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
import { getLinkPreview } from 'link-preview-js';
import { Link } from '../interfaces/interfaces';
import { generateLinkId } from '../utils/idGenerator';
import { resolveUrl } from '../utils/urlResolver';
import { checkLinkStatus } from '../utils/linkChecker';
import { resolveDNSHost } from '../utils/dnsResolver';
import { fetchOEmbed } from '../utils/oEmbed';
import { getPlatform } from '../utils/getPlatform';
import { findByUrl, saveLink, getDistinctTags } from '../utils/db';
import { TagInput } from '../components/TagInput';
import { CollectionPicker } from '../components/CollectionPicker';
import { N } from '../constants/theme';
import { minimizeApp } from '../utils/minimizeApp';

type Phase = 'idle' | 'analyzing' | 'ready' | 'saving';

export default function QuickSave() {
  const { sharedUrl } = useLocalSearchParams();

  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<Partial<Link> | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [snackMsg, setSnackMsg] = useState('');

  const isMountedRef = useRef(true);

  useEffect(() => {
    getDistinctTags().then(setAllTags).catch(() => {});
  }, []);

  const showSnack = (msg: string) => {
    setSnackMsg(msg);
    setTimeout(() => setSnackMsg(''), 3000);
  };

  const analyze = useCallback(async (urlInput: string) => {
    setPhase('analyzing');
    setError('');

    try {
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
      if (status === 'dead') {
        setError('Link appears to be dead');
        setPhase('idle');
        return;
      }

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
  }, []);

  useEffect(() => {
    if (sharedUrl && typeof sharedUrl === 'string') {
      analyze(sharedUrl);
    }
    return () => { isMountedRef.current = false; };
  }, [sharedUrl, analyze]);

  const handleSave = async () => {
    if (!preview) return;
    setPhase('saving');
    try {
      await saveLink({
        ...preview,
        status: preview.status || 'unknown',
        title: preview.title || 'Link',
        description: preview.description || '',
        domain: preview.domain || '',
        tags,
        collectionId: collectionId ?? undefined,
        state: 'unread',
        pinned: false,
        ignored: false,
      } as Link);
      showSnack('Link saved!');
      setTimeout(() => {
        router.back();
        minimizeApp();
      }, 200);
    } catch {
      setPhase('ready');
      showSnack('Failed to save');
    }
  };

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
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
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.body}>
          {phase === 'analyzing' && (
            <View style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={N.accent} />
              <Text style={styles.loadingText}>Fetching link info…</Text>
            </View>
          )}

          {error ? (
            <View style={styles.errorBlock}>
              <Ionicons name="alert-circle" size={20} color={N.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {preview && (
            <>
              {/* Preview card */}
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

              {/* Tags */}
              <Text style={styles.sectionLabel}>Tags</Text>
              <TagInput tags={tags} onChange={setTags} allTags={allTags} placeholder="Add tag…" />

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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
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
  body: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, gap: 16 },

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

  saveBtn: {
    backgroundColor: N.accent,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },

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
  snackText: { color: '#ffffff', fontSize: 14, fontWeight: '500' },
});
