import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import NavBar from '../components/NavBar';
import { Button } from '../components/Button';
import { CollectionPicker } from '../components/CollectionPicker';
import { useTheme } from '../hooks/useTheme';
import { useSubscription } from '../components/SubscriptionProvider';
import { parseBookmarkHtml, ParsedBookmark } from '../utils/bookmarkParser';
import { importBookmarks, summarizeForPreview, ImportProgress, ImportSummary } from '../utils/importLinks';

type Phase = 'pick' | 'preview' | 'importing' | 'summary' | 'error';

// Rough real-world timing (see docs/CONVERSATION_FULL.md research + verified
// timeout constants in utils/urlResolver.ts / utils/linkPreview.ts): most
// links resolve in ~1-2s, a dead/slow one can take up to ~18-20s before
// timing out. At CONCURRENCY (utils/importLinks.ts) concurrent fetches this
// averages out to roughly 2-3s of wall-clock time per link.
const CONCURRENCY_FOR_ESTIMATE = 6;
const AVG_SECONDS_PER_LINK = 2.5;

function estimateMinutesLabel(total: number): string {
  const seconds = (total / CONCURRENCY_FOR_ESTIMATE) * AVG_SECONDS_PER_LINK;
  const minutes = seconds / 60;
  if (minutes <= 1.5) return '~1 minute';
  const low = Math.max(1, Math.floor(minutes * 0.7));
  const high = Math.max(low + 1, Math.ceil(minutes * 1.4));
  return `~${low}-${high} minutes`;
}

export default function ImportScreen() {
  const { t } = useTranslation();
  const T = useTheme();
  const { isPro } = useSubscription();

  const [phase, setPhase] = useState<Phase>('pick');
  const [bookmarks, setBookmarks] = useState<ParsedBookmark[]>([]);
  const [sectionsFound, setSectionsFound] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const preview = useMemo(() => summarizeForPreview(bookmarks), [bookmarks]);

  const handlePickFile = async () => {
    setPicking(true);
    try {
      const pick = await DocumentPicker.getDocumentAsync({
        type: ['text/html', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (pick.canceled || !pick.assets?.[0]) return;

      const html = await FileSystem.readAsStringAsync(pick.assets[0].uri);
      const parsed = await parseBookmarkHtml(html);

      if (parsed.bookmarks.length === 0) {
        setErrorMessage(t('import.noLinksFound'));
        setPhase('error');
        return;
      }

      setBookmarks(parsed.bookmarks);
      setSectionsFound(parsed.sectionsFound);
      setPhase('preview');
    } catch {
      setErrorMessage(t('import.parseError'));
      setPhase('error');
    } finally {
      setPicking(false);
    }
  };

  const handleConfirm = async () => {
    setPhase('importing');
    setProgress({ phase: 'importing', processed: 0, total: bookmarks.length, imported: 0, duplicates: 0, skipped: 0 });
    try {
      await activateKeepAwakeAsync();
      const result = await importBookmarks(bookmarks, {
        collectionId: collectionId ?? undefined,
        onProgress: setProgress,
      });
      setSummary(result);
      setPhase('summary');
    } finally {
      await deactivateKeepAwake();
    }
  };

  const handleDone = () => {
    router.replace('/(tabs)');
  };

  const handleRetry = () => {
    setErrorMessage(null);
    setBookmarks([]);
    setPhase('pick');
  };

  const dateLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  if (!isPro) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: T.canvas }]} edges={['top']}>
        <NavBar title={t('import.title')} onBack={() => router.back()} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.centerBlock}>
            <Ionicons name="lock-closed-outline" size={48} color={T.violetBright} style={{ marginBottom: 16 }} />
            <Text style={[styles.title, { color: T.ink }]}>{t('pro.benefits.import.title')}</Text>
            <Text style={{ fontSize: 14, color: T.ink3, textAlign: 'center', marginTop: 8 }}>
              {t('pro.benefits.import.description')}
            </Text>
            <Button
              label={t('pro.cta')}
              variant="primary"
              onPress={() => router.push('/pro' as any)}
              style={{ marginTop: 20 }}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: T.canvas }]} edges={['top']}>
      <NavBar
        title={t('import.title')}
        onBack={phase === 'importing' ? undefined : () => router.back()}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {phase === 'pick' && (
          <View style={styles.centerBlock}>
            <Ionicons name="cloud-upload-outline" size={48} color={T.ink3} style={{ marginBottom: 16 }} />
            <Text style={[styles.title, { color: T.ink }]}>{t('import.title')}</Text>
            <Button
              label={t('import.chooseFile')}
              variant="primary"
              loading={picking}
              disabled={picking}
              onPress={handlePickFile}
              style={{ marginTop: 20 }}
            />
          </View>
        )}

        {phase === 'error' && (
          <View style={styles.centerBlock}>
            <Ionicons name="alert-circle-outline" size={48} color={T.dead} style={{ marginBottom: 16 }} />
            <Text style={[styles.title, { color: T.ink }]}>{errorMessage}</Text>
            <Button label={t('import.chooseFile')} variant="secondary" onPress={handleRetry} style={{ marginTop: 20 }} />
          </View>
        )}

        {phase === 'preview' && (
          <View>
            <Text style={[styles.bigStat, { color: T.ink }]}>{t('import.foundLinks', { count: preview.total })}</Text>

            {sectionsFound.length > 0 && (
              <Text style={[styles.subStat, { color: T.ink2 }]}>
                {t('import.unreadArchived', { unread: preview.unreadCount, archived: preview.archivedCount })}
              </Text>
            )}

            {preview.dateRange && (
              <Text style={[styles.subStat, { color: T.ink2 }]}>
                {t('import.dateRange', {
                  earliest: dateLabel(preview.dateRange.earliest),
                  latest: dateLabel(preview.dateRange.latest),
                })}
              </Text>
            )}

            {preview.tagCount > 0 && (
              <Text style={[styles.subStat, { color: T.ink2 }]}>
                {t('import.tagsFound', { count: preview.tagCount })}
              </Text>
            )}

            <View style={{ marginTop: 20 }}>
              <Text style={[styles.label, { color: T.ink2 }]}>{t('import.selectCollection')}</Text>
              <CollectionPicker selectedId={collectionId} onSelect={setCollectionId} />
            </View>

            <View style={[styles.noticeBox, { backgroundColor: T.surface, borderColor: T.hairline }]}>
              <Ionicons name="time-outline" size={16} color={T.ink2} />
              <Text style={[styles.noticeText, { color: T.ink2 }]}>
                {t('import.estimatedTime', { time: estimateMinutesLabel(preview.total) })}
              </Text>
            </View>

            <View style={styles.actionRow}>
              <Button label={t('import.cancel')} variant="secondary" onPress={() => router.back()} style={{ flex: 1 }} />
              <Button
                label={t('import.confirmImport', { count: preview.total })}
                variant="primary"
                onPress={handleConfirm}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        )}

        {phase === 'importing' && progress && (
          <View style={styles.centerBlock}>
            <Text style={[styles.title, { color: T.ink }]}>{t('import.importing')}</Text>
            <Text style={[styles.subStat, { color: T.ink2, marginTop: 4 }]}>
              {progress.processed}/{progress.total}
            </Text>
            <View style={[styles.progressTrack, { backgroundColor: T.surface }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: T.violet, width: `${(progress.processed / Math.max(1, progress.total)) * 100}%` },
                ]}
              />
            </View>
            <View style={[styles.noticeBox, { backgroundColor: T.surface, borderColor: T.hairline, marginTop: 20 }]}>
              <Ionicons name="phone-portrait-outline" size={16} color={T.ink2} />
              <Text style={[styles.noticeText, { color: T.ink2 }]}>{t('import.keepAppOpen')}</Text>
            </View>
          </View>
        )}

        {phase === 'summary' && summary && (
          <View style={styles.centerBlock}>
            <Ionicons name="checkmark-circle-outline" size={48} color={T.violet} style={{ marginBottom: 16 }} />
            <Text style={[styles.bigStat, { color: T.ink }]}>{t('import.summaryImported', { count: summary.imported })}</Text>
            {summary.duplicates > 0 && (
              <Text style={[styles.subStat, { color: T.ink2 }]}>
                {t('import.summaryDuplicates', { count: summary.duplicates })}
              </Text>
            )}
            {summary.skipped > 0 && (
              <Text style={[styles.subStat, { color: T.ink2 }]}>
                {t('import.summarySkipped', { count: summary.skipped })}
              </Text>
            )}
            <Button label={t('import.done')} variant="primary" onPress={handleDone} style={{ marginTop: 20 }} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, flexGrow: 1 },
  centerBlock: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  bigStat: { fontSize: 24, fontWeight: '700', marginBottom: 6 },
  subStat: { fontSize: 14, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginTop: 20,
  },
  noticeText: { fontSize: 13, flex: 1 },
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 24 },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
});
