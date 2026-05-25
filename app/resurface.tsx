import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, Share, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLinks, updateLink, deleteLink } from '../utils/db';
import { Link as LinkType } from '../interfaces/interfaces';
import { N } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import { getTodaysPicks, getOnThisDay } from '../utils/resurfaceEngine';
import NavBar from '../components/NavBar';
import LinkRow from '../components/LinkRow';
import EmptyState from '../components/EmptyState';

export default function Resurface() {
  const { t } = useTranslation();
  const { insets } = useResponsiveSize();
  const MILESTONE_KEYS: Record<number, string> = { 7: '7days', 30: '30days', 365: '1year' };
  const [loading, setLoading] = useState(true);
  const [todaysPicks, setTodaysPicks] = useState<LinkType[]>([]);
  const [onThisDay, setOnThisDay] = useState<{ milestone: number; links: LinkType[] }[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const allLinks = await getLinks();
        const picks = getTodaysPicks(allLinks);
        setTodaysPicks(picks);
        const milestones = getOnThisDay(allLinks);
        setOnThisDay(milestones);
      } catch {
        setTodaysPicks([]);
        setOnThisDay([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleTogglePin = async (id: string) => {
    try {
      const link = todaysPicks.find(l => l.id === id) || onThisDay.flatMap(g => g.links).find(l => l.id === id);
      if (!link) return;
      const pinned = !link.pinned;
      await updateLink(id, { pinned });
      setTodaysPicks(prev => prev.map(l => l.id === id ? { ...l, pinned } : l));
      setOnThisDay(prev => prev.map(g => ({
        ...g,
        links: g.links.map(l => l.id === id ? { ...l, pinned } : l),
      })));
    } catch {
      Alert.alert(t('common.error'), t('errors.failedUpdate'));
    }
  };

  const handleArchiveLink = async (id: string) => {
    try {
      await updateLink(id, { state: 'archived' });
      setTodaysPicks(prev => prev.filter(l => l.id !== id));
      setOnThisDay(prev => prev.map(g => ({
        ...g,
        links: g.links.filter(l => l.id !== id),
      })).filter(g => g.links.length > 0));
    } catch {
      Alert.alert(t('common.error'), t('errors.failedArchive'));
    }
  };

  const handleShareLink = async (link: LinkType) => {
    try {
      await Share.share({ message: link.url });
    } catch {
      // silent
    }
  };

  const handleDeleteLink = async (id: string) => {
    Alert.alert(
      t('library.deleteAlert.title'),
      t('library.deleteAlert.message'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLink(id);
              setTodaysPicks(prev => prev.filter(l => l.id !== id));
              setOnThisDay(prev => prev.map(g => ({
                ...g,
                links: g.links.filter(l => l.id !== id),
              })).filter(g => g.links.length > 0));
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <Text style={{ fontSize: 18, color: N.muted }}>{t('common.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <NavBar title={t('resurface.title')} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 8,
          paddingBottom: 40 + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ marginBottom: 16 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 4,
              paddingVertical: 12,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: N.ink, letterSpacing: -0.2 }}>
              {t('resurface.todaysPicks')}
            </Text>
            <Text style={{ fontSize: 13, color: N.faint, fontWeight: '600' }}>{todaysPicks.length}</Text>
          </View>
          {todaysPicks.length > 0 ? (
            todaysPicks.map(link => (
              <LinkRow
                key={link.id}
                link={link}
                onPress={() => router.push(`/links/${link.id}`)}
                onOpen={() => {
                  if (link.url) Linking.openURL(link.url).catch(() => {});
                }}
                isPinned={link.pinned}
                onPin={() => handleTogglePin(link.id)}
                onArchive={() => handleArchiveLink(link.id)}
                onShare={() => handleShareLink(link)}
                onDelete={() => handleDeleteLink(link.id)}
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

        <View style={{ marginBottom: 16 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 4,
              paddingVertical: 12,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: N.ink, letterSpacing: -0.2 }}>
              {t('resurface.onThisDay')}
            </Text>
            <Text style={{ fontSize: 13, color: N.faint, fontWeight: '600' }}>
              {onThisDay.reduce((sum, g) => sum + g.links.length, 0)}
            </Text>
          </View>
          {onThisDay.length > 0 ? (
            onThisDay.map(group => (
              <View key={group.milestone} style={{ marginTop: 8 }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: N.muted,
                    paddingHorizontal: 4,
                    paddingVertical: 4,
                  }}
                >
                  {(() => { const key = MILESTONE_KEYS[group.milestone]; return key ? t(`resurface.milestones.${key}` as any) : ''; })()}
                </Text>
                {group.links.map(link => (
                  <LinkRow
                    key={link.id}
                    link={link}
                    onPress={() => router.push(`/links/${link.id}`)}
                    onOpen={() => {
                      if (link.url) Linking.openURL(link.url).catch(() => {});
                    }}
                    isPinned={link.pinned}
                    onPin={() => handleTogglePin(link.id)}
                    onArchive={() => handleArchiveLink(link.id)}
                    onShare={() => handleShareLink(link)}
                    onDelete={() => handleDeleteLink(link.id)}
                  />
                ))}
              </View>
            ))
          ) : (
            <EmptyState
              emoji="🕰️"
              title={t('resurface.emptyOnThisDay.title')}
              subtitle={t('resurface.emptyOnThisDay.subtitle')}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
