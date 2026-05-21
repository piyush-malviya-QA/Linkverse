import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks, getCollections } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { N, MONO } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import LargeTitle from '../../components/LargeTitle';
import StatsBar from '../../components/StatsBar';
import CollectionCard from '../../components/CollectionCard';
import FAB from '../../components/FAB';

const COLLECTION_COLORS = [
  { bg: N.blueSoft, fg: N.blue },
  { bg: N.purpleSoft, fg: N.purple },
  { bg: N.greenSoft, fg: N.green },
  { bg: N.pinkSoft, fg: N.pink },
  { bg: N.amberSoft, fg: N.amber },
  { bg: N.orangeSoft, fg: N.orange },
  { bg: N.redSoft, fg: N.red },
];

function getCollectionIcon(name: string): keyof typeof Ionicons.glyphMap {
  const lower = name.toLowerCase();
  if (lower.includes('read')) return 'book-outline';
  if (lower.includes('research')) return 'flask-outline';
  if (lower.includes('design')) return 'color-palette-outline';
  if (lower.includes('inbox')) return 'mail-outline';
  if (lower.includes('work')) return 'briefcase-outline';
  if (lower.includes('personal')) return 'person-outline';
  if (lower.includes('dev') || lower.includes('code')) return 'code-slash-outline';
  if (lower.includes('video')) return 'videocam-outline';
  if (lower.includes('music')) return 'musical-notes-outline';
  if (lower.includes('photo') || lower.includes('image')) return 'image-outline';
  if (lower.includes('news')) return 'newspaper-outline';
  if (lower.includes('tool')) return 'construct-outline';
  return 'information-circle';
}

function getCollectionColor(index: number) {
  return COLLECTION_COLORS[index % COLLECTION_COLORS.length];
}

interface SmartFilterRowProps {
  icon: string;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle: string;
  onPress: () => void;
}

function SmartFilterRow({ icon, iconBg, iconColor, title, subtitle, onPress }: SmartFilterRowProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingLeft: 16,
        paddingRight: 10,
        paddingVertical: 12,
        minHeight: 60,
        borderBottomWidth: 1,
        borderBottomColor: N.line,
        backgroundColor: N.canvas,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 8,
          backgroundColor: iconBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 16 }}>{icon}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14,
            fontWeight: '500',
            color: N.text,
            letterSpacing: -0.01 * 14,
            lineHeight: 14 * 1.3,
            marginBottom: 3,
          }}
        >
          {title}
        </Text>
        <Text style={{ fontSize: 12, color: N.muted, fontFamily: MONO }}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={N.faint} />
    </TouchableOpacity>
  );
}

export default function CollectionsScreen() {
  const [links, setLinks] = useState<Link[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const { insets } = useResponsiveSize();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = (screenWidth - 32 - 10) / 2; // 16px padding each side + 10px gap

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [fetchedLinks, fetchedCollections] = await Promise.all([
          getLinks(),
          getCollections(),
        ]);
        if (!cancelled) {
          setLinks(fetchedLinks);
          setCollections(fetchedCollections);
        }
      } catch {
        // Non-fatal: leave arrays empty
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const totalLinks = links.length;
  const pinnedCount = links.filter(l => l.pinned).length;
  const collectionsCount = collections.length;
  const deadCount = links.filter(l => l.status === 'dead').length;
  const resurfaceCount = links.filter(l => l.resurfaceEnabled && l.state !== 'archived').length;

  const stats = [
    { label: 'Total', value: totalLinks.toLocaleString() },
    { label: 'Pinned', value: pinnedCount.toLocaleString() },
    { label: 'Lists', value: collectionsCount.toLocaleString() },
    { label: 'Dead', value: deadCount.toLocaleString() },
  ];

  const collectionLinkCounts = new Map<string, number>();
  for (const link of links) {
    if (link.collectionId) {
      collectionLinkCounts.set(link.collectionId, (collectionLinkCounts.get(link.collectionId) ?? 0) + 1);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <LargeTitle title="Collections" />
        <StatsBar stats={stats} />

        {/* My Collections */}
        <Text
          style={{
            fontSize: 12,
            fontWeight: '600',
            color: N.muted,
            textTransform: 'uppercase',
            fontFamily: MONO,
            paddingHorizontal: 16,
            marginBottom: 10,
            marginTop: 4,
          }}
        >
          My Collections
        </Text>

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: 16,
            gap: 10,
            marginBottom: 16,
          }}
        >
          {collections.map((collection, index) => {
            const color = getCollectionColor(index);
            const count = collectionLinkCounts.get(collection.id) ?? 0;
            return (
              <View key={collection.id} style={{ width: cardWidth }}>
                <CollectionCard
                  name={collection.name}
                  count={count}
                  icon={getCollectionIcon(collection.name)}
                  iconBg={color.bg}
                  iconColor={color.fg}
                  onPress={() => {
                    // TODO: navigate to collection detail
                  }}
                />
              </View>
            );
          })}
          <View style={{ width: cardWidth }}>
            <TouchableOpacity
              activeOpacity={0.7}
              style={{
                backgroundColor: N.canvas,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: N.line2,
                borderRadius: 12,
                padding: 14,
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                minHeight: 88,
              }}
              onPress={() => {
                // TODO: create new collection
              }}
            >
              <Ionicons name="add" size={22} color={N.muted} />
              <Text style={{ fontSize: 13, fontWeight: '500', color: N.muted }}>New collection</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Smart Filters */}
        <Text
          style={{
            fontSize: 12,
            fontWeight: '600',
            color: N.muted,
            textTransform: 'uppercase',
            fontFamily: MONO,
            paddingHorizontal: 16,
            marginBottom: 10,
            marginTop: 4,
          }}
        >
          Smart Filters
        </Text>

        <View style={{ marginHorizontal: 16, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: N.line, marginBottom: 16 }}>
          <SmartFilterRow
            icon="⚠️"
            iconBg={N.redSoft}
            iconColor={N.red}
            title="Dead Links"
            subtitle={`${deadCount} broken URLs detected`}
            onPress={() => router.push('/deadlinks')}
          />
          <SmartFilterRow
            icon="⏱"
            iconBg={N.amberSoft}
            iconColor={N.amber}
            title="Resurface"
            subtitle={`${resurfaceCount} links to revisit`}
            onPress={() => router.push('/resurface')}
          />
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
        <FAB onPress={() => router.push('/addlink')} />
      </View>
    </SafeAreaView>
  );
}
