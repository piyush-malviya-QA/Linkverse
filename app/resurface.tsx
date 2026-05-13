import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks } from '../utils/db';
import { Link as LinkType } from '../interfaces/interfaces';
import { LinkCard } from '../components/LinkCard';
import { N } from '../constants/theme';
import {
  getTodaysPicks,
  getOnThisDay,
  MIN_LINKS_TO_SHOW,
} from '../utils/resurfaceEngine';

const MILESTONE_LABELS: Record<number, string> = {
  7: '7 days ago',
  30: '30 days ago',
  365: '1 year ago',
};

function EmptyState() {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyEmoji}>🌱</Text>
      <Text style={styles.emptyTitle}>How it works</Text>
      <Text style={styles.emptySubtitle}>
        Save {MIN_LINKS_TO_SHOW}+ links to start seeing resurface picks.
      </Text>
      <Text style={styles.emptySubtitle}>
        Links come back at the right time — we remember for you.
      </Text>
    </View>
  );
}

function NoPicksState() {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyEmoji}>✨</Text>
      <Text style={styles.emptyTitle}>All caught up!</Text>
      <Text style={styles.emptySubtitle}>
        No links are due for resurfacing right now. New picks will appear as links become ready.
      </Text>
    </View>
  );
}

export default function Resurface() {
  const [links, setLinks] = useState<LinkType[]>([]);
  const [loading, setLoading] = useState(true);
  const [todaysPicks, setTodaysPicks] = useState<LinkType[]>([]);
  const [onThisDay, setOnThisDay] = useState<{ milestone: number; links: LinkType[] }[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const allLinks = await getLinks();
        setLinks(allLinks);

        const picks = getTodaysPicks(allLinks);
        setTodaysPicks(picks);

        const milestones = getOnThisDay(allLinks);
        setOnThisDay(milestones);
      } catch {
        setLinks([]);
        setTodaysPicks([]);
        setOnThisDay([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const totalLinks = links.length;

  if (totalLinks < MIN_LINKS_TO_SHOW) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
            <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
            <Text style={styles.headerBackText}>Linkverse</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Resurface</Text>
          <View style={styles.headerBack} />
        </View>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <EmptyState />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
          <Text style={styles.headerBackText}>Linkverse</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Resurface</Text>
        <View style={styles.headerBack} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {todaysPicks.length === 0 && onThisDay.length === 0 ? (
          <NoPicksState />
        ) : (
          <>
            {todaysPicks.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>Today&apos;s Picks</Text>
                  <Text style={styles.sectionCount}>{todaysPicks.length}</Text>
                </View>
                {todaysPicks.map(link => (
                  <LinkCard
                    key={link.id}
                    link={link}
                    onOpen={id => router.push(`/links/${id}`)}
                  />
                ))}
              </View>
            )}

            {onThisDay.map(group => (
              <View key={group.milestone} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionLabel}>
                    On This Day — {MILESTONE_LABELS[group.milestone]}
                  </Text>
                  <Text style={styles.sectionCount}>{group.links.length}</Text>
                </View>
                {group.links.map(link => (
                  <LinkCard
                    key={link.id}
                    link={link}
                    onOpen={id => router.push(`/links/${id}`)}
                  />
                ))}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f4f1' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 18, color: '#767468' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e8e7e3',
    backgroundColor: '#ffffff',
  },
  headerBack: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6, borderRadius: 6, minWidth: 60 },
  headerBackText: { fontSize: 15, color: '#767468', fontWeight: '500' },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#2d2a26' },

  scrollContent: { paddingBottom: 40, paddingHorizontal: 12, paddingTop: 8 },

  section: { marginBottom: 16 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 12,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2d2a26',
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontSize: 13,
    color: '#9c9a94',
    fontWeight: '600',
  },

  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyEmoji: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#2d2a26', marginBottom: 8 },
  emptySubtitle: { fontSize: 15, color: '#767468', textAlign: 'center', lineHeight: 22, marginBottom: 4 },
});
