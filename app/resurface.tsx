import { router } from 'expo-router';
import { useEffect, useState } from 'react';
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

const MILESTONE_LABELS: Record<number, string> = {
  7: '7 days ago',
  30: '30 days ago',
  365: '1 year ago',
};

export default function Resurface() {
  const { insets } = useResponsiveSize();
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
      Alert.alert('Error', 'Failed to update link');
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
      Alert.alert('Error', 'Failed to archive link');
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
      'Delete Link',
      'Are you sure you want to delete this link? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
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
              Alert.alert('Error', 'Failed to delete link');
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
          <Text style={{ fontSize: 18, color: N.muted }}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <NavBar title="Resurface" onBack={() => router.back()} />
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
              Today&apos;s Picks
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
              title="No picks right now"
              subtitle="Links come back to you at spaced intervals when they're due for a revisit. Unread links are prioritized first, then the ones you haven't seen in a while."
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
              On This Day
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
                  {MILESTONE_LABELS[group.milestone]}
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
              title="Nothing from this date yet"
              subtitle="This section shows links you saved on this exact date — 7 days, 30 days, or a year ago. As you save links over time, they'll reappear here on their anniversary."
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
