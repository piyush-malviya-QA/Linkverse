import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks } from '../utils/db';
import { Link as LinkType } from '../interfaces/interfaces';
import { LinkCard } from '../components/LinkCard';
import { N } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import {
  getTodaysPicks,
  getOnThisDay,
} from '../utils/resurfaceEngine';

const MILESTONE_LABELS: Record<number, string> = {
  7: '7 days ago',
  30: '30 days ago',
  365: '1 year ago',
};

function TodaysPicksEmpty() {
  return (
    <View style={styles.sectionEmpty}>
      <Text style={styles.sectionEmptyEmoji}>📌</Text>
      <Text style={styles.sectionEmptyTitle}>No picks right now</Text>
      <Text style={styles.sectionEmptySubtitle}>
        Links come back to you at spaced intervals when they&apos;re due for a revisit. Unread links are prioritized first, then the ones you haven&apos;t seen in a while.
      </Text>
    </View>
  );
}

function OnThisDayEmpty() {
  return (
    <View style={styles.sectionEmpty}>
      <Text style={styles.sectionEmptyEmoji}>🕰️</Text>
      <Text style={styles.sectionEmptyTitle}>Nothing from this date yet</Text>
      <Text style={styles.sectionEmptySubtitle}>
        This section shows links you saved on this exact date — 7 days, 30 days, or a year ago. As you save links over time, they&apos;ll reappear here on their anniversary.
      </Text>
    </View>
  );
}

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

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={15} color={N.inkMuted} />
          <Text style={styles.headerBackText}>Linkverse</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Resurface</Text>
        <View style={styles.headerBack} />
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionLabel}>Today&apos;s Picks</Text>
            <Text style={styles.sectionCount}>{todaysPicks.length}</Text>
          </View>
          {todaysPicks.length > 0 ? (
            todaysPicks.map(link => (
              <LinkCard
                key={link.id}
                link={link}
                onOpen={id => router.push(`/links/${id}`)}
              />
            ))
          ) : (
            <TodaysPicksEmpty />
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionLabel}>On This Day</Text>
            <Text style={styles.sectionCount}>{onThisDay.reduce((sum, g) => sum + g.links.length, 0)}</Text>
          </View>
          {onThisDay.length > 0 ? (
            onThisDay.map(group => (
              <View key={group.milestone} style={styles.milestoneGroup}>
                <Text style={styles.milestoneLabel}>{MILESTONE_LABELS[group.milestone]}</Text>
                {group.links.map(link => (
                  <LinkCard
                    key={link.id}
                    link={link}
                    onOpen={id => router.push(`/links/${id}`)}
                  />
                ))}
              </View>
            ))
          ) : (
            <OnThisDayEmpty />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  mutedText: { fontSize: 18, color: N.inkMuted },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
    backgroundColor: N.bg,
  },
  headerBack: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6, borderRadius: 6, minWidth: 60 },
  headerBackText: { fontSize: 15, color: N.inkMuted, fontWeight: '500' },
  headerTitle: { fontSize: 17, fontWeight: '600', color: N.ink },

  scrollContent: { paddingHorizontal: 12, paddingTop: 8 },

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
    color: N.ink,
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontSize: 13,
    color: N.inkFaint,
    fontWeight: '600',
  },
  milestoneGroup: { marginTop: 8 },
  milestoneLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: N.inkMuted,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },

  sectionEmpty: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 32,
    backgroundColor: N.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: N.rule,
  },
  sectionEmptyEmoji: { fontSize: 36, marginBottom: 12 },
  sectionEmptyTitle: { fontSize: 16, fontWeight: '700', color: N.ink, marginBottom: 6 },
  sectionEmptySubtitle: { fontSize: 14, color: N.inkMuted, textAlign: 'center', lineHeight: 20 },
});
