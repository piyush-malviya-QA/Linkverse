import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, ScrollView, Text, View, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Snackbar } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import { getLinks, updateLink } from '../utils/db';
import { Link as LinkType } from '../interfaces/interfaces';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { useResponsiveSize } from '../utils/responsive';
import { getTodaysPicks, handleMarkRead, handleSkipResurface, handleLinkOpened, autoSnoozeStale } from '../utils/resurfaceEngine';
import { cancelLinkReminder, rescheduleOnIntervalAdvance } from '../utils/notificationScheduler';
import NavBar from '../components/NavBar';
import LinkRow from '../components/LinkRow';
import EmptyState from '../components/EmptyState';
import i18n from '../locales';

function SkeletonRow({ opacity }: { opacity: Animated.Value }) {
  const T = useTheme();
  return (
    <Animated.View
      style={{
        height: 60,
        borderRadius: 10,
        backgroundColor: T.surface2,
        marginBottom: 1,
        opacity,
      }}
    />
  );
}

function LoadingSkeleton() {
  const T = useTheme();
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ])
    ).start();
  }, [opacity]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }}>
      <NavBar title="" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ borderRadius: 12, overflow: 'hidden', marginBottom: 20 }}>
          <View style={{ backgroundColor: T.surface, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 1 }}>
            <View style={{ height: 14, width: 120, borderRadius: 6, backgroundColor: T.surface2, opacity: 0.8 }} />
          </View>
          <SkeletonRow opacity={opacity} />
          <SkeletonRow opacity={opacity} />
          <SkeletonRow opacity={opacity} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHeader({ icon, title, count }: { icon: keyof typeof Ionicons.glyphMap; title: string; count: number }) {
  const T = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: T.surface,
        paddingHorizontal: 12,
        paddingVertical: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={icon} size={15} color={T.violet} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: T.ink, letterSpacing: -0.1 }}>{title}</Text>
      </View>
      <View
        style={{
          backgroundColor: 'rgba(124,58,237,0.15)',
          borderRadius: 99,
          paddingHorizontal: 8,
          paddingVertical: 2,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: '600', color: T.violet }}>{count}</Text>
      </View>
    </View>
  );
}

export default function Resurface() {
  const { t } = useTranslation();
  const { insets } = useResponsiveSize();
  const T = useTheme();
  const [loading, setLoading] = useState(true);
  const [todaysPicks, setTodaysPicks] = useState<LinkType[]>([]);
  const [snackbar, setSnackbar] = useState<{ visible: boolean; message: string }>({ visible: false, message: '' });

  useEffect(() => {
    const load = async () => {
      try {
        const allLinks = await getLinks();
        const stale = autoSnoozeStale(allLinks);
        for (const { id, changes } of stale) {
          await updateLink(id, changes);
        }
        const picks = getTodaysPicks(allLinks);
        setTodaysPicks(picks);
      } catch {
        setTodaysPicks([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const findLink = (id: string) => todaysPicks.find(l => l.id === id);

  const removeFromLists = (id: string) => {
    setTodaysPicks(prev => prev.filter(l => l.id !== id));
  };

  const handleMarkDone = async (id: string) => {
    const link = findLink(id);
    if (!link) return;
    const changes = handleMarkRead(link);
    await updateLink(id, changes);
    await cancelLinkReminder(link);
    removeFromLists(id);
  };

  const handleReplay = async (id: string) => {
    const link = findLink(id);
    if (!link) return;
    const changes = handleSkipResurface(link);
    await updateLink(id, changes);
    await cancelLinkReminder(link);
    removeFromLists(id);
  };

  const handleSnooze = async (id: string) => {
    const link = findLink(id);
    if (!link) return;
    const changes = handleLinkOpened(link);
    await updateLink(id, changes);
    const nextAt = changes.nextResurfaceAt ? new Date(changes.nextResurfaceAt) : null;
    if (nextAt) {
      await rescheduleOnIntervalAdvance(link, nextAt);
      const days = Math.ceil((nextAt.getTime() - Date.now()) / 86400000);
      setSnackbar({ visible: true, message: t('resurface.snoozeSnack', { count: days }) });
    } else {
      setSnackbar({ visible: true, message: t('resurface.allCaughtUp') });
    }
    removeFromLists(id);
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  const todayDate = new Date().toLocaleDateString(i18n.language || 'en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }} edges={['top']}>
      <NavBar title={t('resurface.title')} onBack={() => router.back()} />

      <View
        style={{
          backgroundColor: 'rgba(124,58,237,0.15)',
          paddingHorizontal: 16,
          paddingVertical: 7,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          marginTop: 4,
        }}
      >
        <Text style={{ fontSize: 11, color: T.violet, fontWeight: '600', letterSpacing: 0.2 }}>✦</Text>
        <Text style={{ fontSize: 12, color: T.violetBright, fontWeight: '500', fontFamily: MONO }}>{todayDate}</Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: 40 + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ borderRadius: 12, overflow: 'hidden', marginBottom: 20 }}>
          <SectionHeader
            icon="time-outline"
            title={t('resurface.todaysPicks')}
            count={todaysPicks.length}
          />
          {todaysPicks.length > 0 ? (
            todaysPicks.map(link => (
              <LinkRow
                key={link.id}
                link={link}
                onPress={() => router.push(`/links/${link.id}`)}
                onOpen={() => {
                  if (link.url) Linking.openURL(link.url).catch(() => {});
                }}
                onMarkDone={() => handleMarkDone(link.id)}
                onReplay={() => handleReplay(link.id)}
                onSnooze={() => handleSnooze(link.id)}
              />
            ))
          ) : (
            <EmptyState
              emoji="📌"
              title={t('resurface.emptyToday.title')}
              subtitle={t('resurface.emptyToday.subtitle')}
            />
          )}
        </View>
      </ScrollView>

      <Snackbar
        visible={snackbar.visible}
        onDismiss={() => setSnackbar(s => ({ ...s, visible: false }))}
        duration={3000}
      >
        {snackbar.message}
      </Snackbar>
    </SafeAreaView>
  );
}
