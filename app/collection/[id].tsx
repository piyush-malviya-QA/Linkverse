import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLinks, getCollections, updateCollection, deleteCollection, updateLink } from '../../utils/db';
import { Link, Collection } from '../../interfaces/interfaces';
import { N, MONO } from '../../constants/theme';
import { useResponsiveSize } from '../../utils/responsive';
import LinkRow from '../../components/LinkRow';
import DotPopover, { DotPopoverAction } from '../../components/DotPopover';


export default function CollectionDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams();
  const [collection, setCollection] = useState<Collection | null>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [allCollections, setAllCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedLinks, setSelectedLinks] = useState<Set<string>>(new Set());
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [targetCollectionId, setTargetCollectionId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const { insets } = useResponsiveSize();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [fetchedLinks, fetchedCollections] = await Promise.all([
          getLinks(),
          getCollections(),
        ]);
        if (!cancelled) {
          const currentCollection = fetchedCollections.find(c => c.id === id);
          setCollection(currentCollection || null);
          setAllCollections(fetchedCollections);
          setRenameValue(currentCollection?.name || '');
          const collectionLinks = fetchedLinks.filter(l => l.collectionId === id);
          setLinks(collectionLinks);
        }
      } catch {
        // Non-fatal: leave arrays empty
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const handleToggleLinkSelection = (linkId: string) => {
    const newSelected = new Set(selectedLinks);
    if (newSelected.has(linkId)) {
      newSelected.delete(linkId);
    } else {
      newSelected.add(linkId);
    }
    setSelectedLinks(newSelected);
  };

  const handleRenameCollection = async () => {
    if (!renameValue.trim() || !collection) return;
    setIsProcessing(true);
    try {
      await updateCollection(collection.id, { name: renameValue });
      setCollection({ ...collection, name: renameValue });
      setShowRenameModal(false);
      Alert.alert(t('common.success'), t('collectionDetail.renamed'));
    } catch {
      Alert.alert(t('common.error'), t('collectionDetail.renameFailed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteCollection = () => {
    Alert.alert(
      t('collectionDetail.deleteCollectionAlert.title'),
      t('collectionDetail.deleteCollectionAlert.message', { count: links.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            if (!collection) return;
            setIsProcessing(true);
            try {
              await deleteCollection(collection.id);
              Alert.alert(t('common.success'), t('collectionDetail.deleted'));
              router.back();
            } catch {
              Alert.alert(t('common.error'), t('collectionDetail.deleteFailed'));
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  const handleMoveLinks = async () => {
    if (!targetCollectionId || selectedLinks.size === 0) return;
    setIsProcessing(true);
    try {
      await Promise.all(
        Array.from(selectedLinks).map(linkId =>
          updateLink(linkId, { collectionId: targetCollectionId })
        )
      );
      setLinks(links.filter(l => !selectedLinks.has(l.id)));
      setSelectedLinks(new Set());
      setShowMoveModal(false);
      setTargetCollectionId(null);
      Alert.alert(t('common.success'), t('collectionDetail.moved', { count: selectedLinks.size }));
      setSelectionMode(false);
    } catch {
      Alert.alert(t('common.error'), t('collectionDetail.moveFailed'));
    } finally {
      setIsProcessing(false);
    }
  };

  if (!collection && !loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: N.muted }}>{t('collectionDetail.notFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }


  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 20 }}>
          <TouchableOpacity
            onPress={() => {
              if (selectionMode) {
                setSelectionMode(false);
                setSelectedLinks(new Set());
              } else {
                router.back();
              }
            }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              backgroundColor: N.canvas,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={selectionMode ? 'close' : 'chevron-back'} size={20} color={N.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ fontSize: 28, fontWeight: '700', color: N.text }}>
              {collection?.name || t('common.collectionName')}
            </Text>
            <Text style={{ fontSize: 13, color: N.muted, marginTop: 4 }}>
              {selectionMode ? t('collectionDetail.selected', { count: selectedLinks.size }) : t('collectionDetail.links', { count: links.length })}
            </Text>
          </View>
          {!selectionMode && (
            <View style={{ position: 'relative' }}>
              <TouchableOpacity
                onPress={() => setShowPopover(!showPopover)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  backgroundColor: N.canvas,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color={N.text} />
              </TouchableOpacity>
              <DotPopover
                visible={showPopover}
                actions={[
                  {
                    icon: 'pencil',
                    label: t('common.rename'),
                    onPress: () => {
                      setShowPopover(false);
                      setRenameValue(collection?.name || '');
                      setShowRenameModal(true);
                    },
                  },
                  {
                    icon: 'move',
                    label: t('collectionDetail.selectAndMove'),
                    onPress: () => {
                      setShowPopover(false);
                      setSelectionMode(true);
                      setSelectedLinks(new Set());
                    },
                  },
                  {
                    icon: 'trash',
                    label: t('common.delete'),
                    danger: true,
                    onPress: () => {
                      setShowPopover(false);
                      handleDeleteCollection();
                    },
                  },
                ]}
              />
            </View>
          )}
          {selectionMode && selectedLinks.size > 0 && (
            <TouchableOpacity
              onPress={() => setShowMoveModal(true)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: N.blue,
                borderRadius: 8,
                marginLeft: 8,
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>{t('common.move')}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Links List */}
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginVertical: 40 }}>
            <Text style={{ color: N.muted }}>{t('common.loading')}</Text>
          </View>
        ) : links.length === 0 ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginVertical: 40 }}>
            <Ionicons name="folder-open-outline" size={48} color={N.muted} />
            <Text style={{ color: N.muted, marginTop: 12, fontSize: 16 }}>{t('collectionDetail.noLinks')}</Text>
          </View>
        ) : (
          <View style={{ marginHorizontal: 16 }}>
            {links.map((link, index) => (
              <View key={link.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {selectionMode && (
                    <TouchableOpacity
                      onPress={() => handleToggleLinkSelection(link.id)}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 6,
                        borderWidth: 2,
                        borderColor: selectedLinks.has(link.id) ? N.blue : N.line,
                        backgroundColor: selectedLinks.has(link.id) ? N.blue : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: 12,
                      }}
                    >
                      {selectedLinks.has(link.id) && (
                        <Ionicons name="checkmark" size={14} color="#fff" />
                      )}
                    </TouchableOpacity>
                  )}
                  <View style={{ flex: 1 }}>
                    <LinkRow
                      link={link}
                      onPress={() => {
                        if (selectionMode) {
                          handleToggleLinkSelection(link.id);
                        } else {
                          router.push(`/links/${link.id}`);
                        }
                      }}
                    />
                  </View>
                </View>
                {index < links.length - 1 && (
                  <View
                    style={{
                      height: 1,
                      backgroundColor: N.line,
                      marginVertical: 0,
                      marginLeft: selectionMode ? 34 : 0,
                    }}
                  />
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Rename Modal */}
      <Modal
        visible={showRenameModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRenameModal(false)}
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
              {t('collectionDetail.renameCollection')}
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
              value={renameValue}
              onChangeText={setRenameValue}
              editable={!isProcessing}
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
                onPress={() => setShowRenameModal(false)}
                disabled={isProcessing}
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
                onPress={handleRenameCollection}
                disabled={isProcessing}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>
                  {isProcessing ? t('common.saving') : t('common.save')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Move Modal */}
      <Modal
        visible={showMoveModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowMoveModal(false);
          setTargetCollectionId(null);
        }}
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
              maxWidth: 350,
              maxHeight: '80%',
            }}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: '600',
                color: N.text,
                marginBottom: 16,
              }}
            >
              {t('collectionDetail.moveLinksTo', { count: selectedLinks.size })}
            </Text>
            <ScrollView
              style={{ maxHeight: 300, marginBottom: 16 }}
              showsVerticalScrollIndicator={false}
            >
              {allCollections
                .filter(c => c.id !== id)
                .map(col => (
                  <TouchableOpacity
                    key={col.id}
                    onPress={() => setTargetCollectionId(col.id)}
                    style={{
                      paddingVertical: 12,
                      paddingHorizontal: 12,
                      borderRadius: 8,
                      backgroundColor: targetCollectionId === col.id ? N.blueSoft : N.canvas,
                      marginBottom: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text style={{ color: N.text, fontWeight: '500' }}>{col.name}</Text>
                    {targetCollectionId === col.id && (
                      <Ionicons name="checkmark-circle" size={20} color={N.blue} />
                    )}
                  </TouchableOpacity>
                ))}
            </ScrollView>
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
                onPress={() => {
                  setShowMoveModal(false);
                  setTargetCollectionId(null);
                }}
                disabled={isProcessing}
              >
                <Text style={{ color: N.text, fontWeight: '500' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: targetCollectionId ? N.blue : N.line,
                  alignItems: 'center',
                }}
                onPress={handleMoveLinks}
                disabled={!targetCollectionId || isProcessing}
              >
                <Text style={{ color: targetCollectionId ? '#fff' : N.muted, fontWeight: '600' }}>
                  {isProcessing ? t('common.moving') : t('common.move')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
