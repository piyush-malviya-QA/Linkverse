import { useEffect, useState, useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks, getCollections, createCollection } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { N, MONO } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import { isEligibleForResurfacing } from '../../utils/resurfaceEngine';
import LargeTitle from '../../components/LargeTitle';
import StatsBar from '../../components/StatsBar';
import CollectionCard from '../../components/CollectionCard';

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
  const [showNewCollectionModal, setShowNewCollectionModal] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const { insets } = useResponsiveSize();
  const { width: screenWidth } = useWindowDimensions();
  const { t } = useTranslation();
  const cardWidth = (screenWidth - 32 - 10) / 2;

  const loadData = useCallback(async () => {
    try {
      const [fetchedLinks, fetchedCollections] = await Promise.all([
        getLinks(),
        getCollections(),
      ]);
      setLinks(fetchedLinks);
      setCollections(fetchedCollections);
    } catch {
      // Non-fatal: leave arrays empty
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleOpenNewCollectionModal = () => {
    setNewCollectionName('');
    setShowNewCollectionModal(true);
  };

  const handleCreateNewCollection = async () => {
    if (!newCollectionName.trim()) return;
    setIsCreating(true);
    try {
      await createCollection(newCollectionName);
      await loadData();
      setShowNewCollectionModal(false);
      setNewCollectionName('');
      Alert.alert(t('common.success'), t('collections.createSuccess'));
    } catch {
      Alert.alert(t('common.error'), t('collections.createFailed'));
    } finally {
      setIsCreating(false);
    }
  };

  const totalLinks = links.length;
  const pinnedCount = links.filter(l => l.pinned).length;
  const collectionsCount = collections.length;
  const deadCount = links.filter(l => l.status === 'dead').length;
  const resurfaceCount = links.filter(l => isEligibleForResurfacing(l)).length;

  const stats = [
    { label: t('collections.stats.total'), value: totalLinks.toLocaleString() },
    { label: t('collections.stats.pinned'), value: pinnedCount.toLocaleString() },
    { label: t('collections.stats.lists'), value: collectionsCount.toLocaleString() },
    { label: t('collections.stats.dead'), value: deadCount.toLocaleString() },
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
        <LargeTitle title={t('collections.title')} />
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
          {t('collections.myCollections')}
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
          {collections.map((collection) => {
            const count = collectionLinkCounts.get(collection.id) ?? 0;
            return (
              <View key={collection.id} style={{ width: cardWidth }}>
                <CollectionCard
                  name={collection.name}
                  count={count}
                  onPress={() => {
                    router.push(`/collection/${collection.id}`);
                  }}
                />
              </View>
            );
          })}
          <View style={{ width: cardWidth }}>
            <CollectionCard
              name={t('collections.newCollection')}
              count={0}
              onPress={handleOpenNewCollectionModal}
            />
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
          {t('collections.smartFilters')}
        </Text>

        <View style={{ marginHorizontal: 16, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: N.line, marginBottom: 16 }}>
          <SmartFilterRow
            icon="⚠️"
            iconBg={N.redSoft}
            iconColor={N.red}
            title={t('collections.deadLinks')}
            subtitle={t('collections.deadLinksSubtitle', { count: deadCount })}
            onPress={() => router.push('/deadlinks')}
          />
          <SmartFilterRow
            icon="⏱"
            iconBg={N.amberSoft}
            iconColor={N.amber}
            title={t('collections.resurface')}
            subtitle={t('collections.resurfaceSubtitle', { count: resurfaceCount })}
            onPress={() => router.push('/resurface')}
          />
        </View>
      </ScrollView>

      {/* New Collection Modal */}
      <Modal
        visible={showNewCollectionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNewCollectionModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 20,
          }}
        >
          <View
            style={{
              backgroundColor: N.surface,
              borderRadius: 16,
              padding: 20,
              width: '100%',
              maxWidth: 300,
            }}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: '600',
                color: N.text,
                marginBottom: 12,
              }}
            >
              {t('collections.newCollection')}
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: N.line,
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 16,
                color: N.text,
                marginBottom: 16,
                backgroundColor: N.canvas,
              }}
              placeholder={t('common.collectionName')}
              placeholderTextColor={N.muted}
              value={newCollectionName}
              onChangeText={setNewCollectionName}
              editable={!isCreating}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: N.canvas,
                  alignItems: 'center',
                }}
                onPress={() => setShowNewCollectionModal(false)}
                disabled={isCreating}
              >
                <Text style={{ color: N.text, fontWeight: '500' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: N.blue,
                  alignItems: 'center',
                }}
                onPress={handleCreateNewCollection}
                disabled={isCreating}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>
                  {isCreating ? t('common.creating') : t('common.create')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
