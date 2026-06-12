import { useEffect, useState, useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks, getCollections, createCollection } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { DARK, MONO } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import { isEligibleForResurfacing } from '../../utils/resurfaceEngine';
import LargeTitle from '../../components/LargeTitle';
import StatsBar from '../../components/StatsBar';
import CollectionCard from '../../components/CollectionCard';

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

  const stats = [
    { label: t('collections.stats.total'), value: totalLinks.toLocaleString() },
    { label: t('collections.stats.pinned'), value: pinnedCount.toLocaleString() },
    { label: t('collections.stats.lists'), value: collectionsCount.toLocaleString() },
    { label: t('collections.stats.dead'), value: deadCount.toLocaleString(), danger: true },
  ];

  const collectionLinkCounts = new Map<string, number>();
  for (const link of links) {
    if (link.collectionId) {
      collectionLinkCounts.set(link.collectionId, (collectionLinkCounts.get(link.collectionId) ?? 0) + 1);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: DARK.canvas }} edges={['top']}>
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
            color: DARK.ink3,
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

        {/* Smart Filters section */}
        <Text style={{
          fontFamily: MONO, fontSize: 10, letterSpacing: 1.8,
          textTransform: 'uppercase', color: DARK.ink3,
          marginTop: 20, marginBottom: 8, marginHorizontal: 2,
          paddingHorizontal: 16,
        }}>
          Smart Filters
        </Text>

        <View style={{ paddingHorizontal: 16 }}>
          <TouchableOpacity
            onPress={() => router.push('/deadlinks')}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12,
              backgroundColor: DARK.surface, borderWidth: 1, borderColor: DARK.hairline,
              borderRadius: 16, padding: 13, paddingHorizontal: 14, marginBottom: 8,
            }}>
            <View style={{
              width: 38, height: 38, borderRadius: 12,
              backgroundColor: 'rgba(248,113,122,0.1)',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <Ionicons name="unlink-outline" size={17} color={DARK.dead} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: DARK.ink }}>Dead Links</Text>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: DARK.ink3, letterSpacing: 0.6 }}>
                BROKEN · NEEDS ATTENTION
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={DARK.ink3} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/resurface' as any)}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12,
              backgroundColor: DARK.surface, borderWidth: 1, borderColor: DARK.hairline,
              borderRadius: 16, padding: 13, paddingHorizontal: 14, marginBottom: 8,
            }}>
            <View style={{
              width: 38, height: 38, borderRadius: 12,
              backgroundColor: 'rgba(124,58,237,0.12)',
              borderWidth: 1, borderColor: 'rgba(167,139,250,0.22)',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <Ionicons name="refresh-circle-outline" size={17} color={DARK.violetBright} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: DARK.ink }}>Resurface</Text>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: DARK.ink3, letterSpacing: 0.6 }}>
                READY TO REVISIT TODAY
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={DARK.ink3} />
          </TouchableOpacity>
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
              backgroundColor: DARK.surface,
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
                color: DARK.ink,
                marginBottom: 12,
              }}
            >
              {t('collections.newCollection')}
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: DARK.hairline,
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 16,
                color: DARK.ink,
                marginBottom: 16,
                backgroundColor: DARK.canvas,
              }}
              placeholder={t('common.collectionName')}
              placeholderTextColor={DARK.ink3}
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
                  backgroundColor: DARK.canvas,
                  alignItems: 'center',
                }}
                onPress={() => setShowNewCollectionModal(false)}
                disabled={isCreating}
              >
                <Text style={{ color: DARK.ink, fontWeight: '500' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: DARK.violetBright,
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
