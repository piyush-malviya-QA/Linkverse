import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { useTheme } from '../hooks/useTheme';
import { Collection } from '../interfaces/interfaces';
import { getCollections, createCollection } from '../utils/db';
import { useSafeInsets } from '../utils/responsive';

const COLLECTION_ICONS = ['📚', '🧪', '🎨', '📥', '📁', '🗂️', '🔖', '💡', '🎯', '📦'];

interface CollectionPickerProps {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function CollectionPicker({ selectedId, onSelect }: CollectionPickerProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [showNewInput, setShowNewInput] = useState(false);
  const { bottom } = useSafeInsets();
  const T = useTheme();

  const fetchCollections = async () => {
    setLoading(true);
    try {
      setCollections(await getCollections());
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCollections();
  }, []);

  useEffect(() => {
    if (visible) fetchCollections();
  }, [visible]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const col = await createCollection(name);
      setCollections(prev => [...prev, col]);
      onSelect(col.id);
      setNewName('');
      setShowNewInput(false);
      setVisible(false);
    } catch {
      // Silent
    } finally {
      setCreating(false);
    }
  };

  const close = () => {
    setVisible(false);
    setShowNewInput(false);
    Keyboard.dismiss();
  };

  const styles = useMemo(() => StyleSheet.create({
    trigger: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: T.hairline,
      borderRadius: 6,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: T.surface,
    },
    triggerIcon: {
      fontSize: 16,
      lineHeight: 20,
    },
    triggerText: {
      flex: 1,
      fontSize: 14,
      color: T.ink,
      fontWeight: '500',
    },
    triggerPlaceholder: {
      color: T.ink2,
      fontWeight: '400',
    },

    // Modal overlay
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    sheetContainer: {
      width: '100%',
      backgroundColor: T.screen,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
    },
    sheet: {
      backgroundColor: T.screen,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      paddingHorizontal: 16,
      paddingBottom: 20,
      maxHeight: '75%',
    },

    // Handle
    handle: {
      width: 36,
      height: 4,
      backgroundColor: T.hairlineStrong,
      borderRadius: 2,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 14,
    },

    // Header
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: T.ink,
    },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
    },
    newBtnText: {
      fontSize: 13,
      color: T.violet,
      fontWeight: '500',
    },

    // New collection inline form
    newRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 8,
      paddingVertical: 8,
      backgroundColor: T.surface,
      borderRadius: 6,
      marginBottom: 10,
    },
    newInput: {
      flex: 1,
      fontSize: 13,
      color: T.ink,
      borderWidth: 1,
      borderColor: T.hairlineStrong,
      borderRadius: 4,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: T.screen,
    },
    cancelNewBtn: {
      paddingHorizontal: 4,
      paddingVertical: 2,
    },

    // Loading
    loading: {
      paddingVertical: 40,
      alignItems: 'center',
    },

    // List
    listContainer: {
      paddingBottom: 8,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderRadius: 4,
      marginBottom: 2,
    },
    optionSelected: {
      backgroundColor: T.surface2,
    },
    optionText: {
      flex: 1,
      fontSize: 14,
      color: T.ink,
    },
    optionName: {
      fontWeight: '500',
    },
    noIconBox: {
      width: 24,
      height: 24,
      borderRadius: 4,
      backgroundColor: T.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    collectionIcon: {
      fontSize: 18,
      lineHeight: 24,
      width: 24,
      textAlign: 'center',
    },
  }), [T]);

  const getIcon = (index: number) => COLLECTION_ICONS[index % COLLECTION_ICONS.length];

  const selected = collections.find(c => c.id === selectedId);

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setVisible(true)}
        activeOpacity={0.7}
      >
        {selected ? (
          <>
            <Text style={styles.triggerIcon}>
              {getIcon(collections.indexOf(selected))}
            </Text>
            <Text style={styles.triggerText}>{selected.name}</Text>
          </>
        ) : (
          <>
            <Ionicons name="add" size={14} color={T.ink2} />
            <Text style={[styles.triggerText, styles.triggerPlaceholder]}>
              {t('components.collectionPicker.addToCollection')}
            </Text>
          </>
        )}
        <Ionicons name="chevron-forward" size={12} color={T.ink3} />
      </TouchableOpacity>

      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={close}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={close} />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[styles.sheetContainer, { paddingBottom: Math.max(20, bottom) }]}
          >
            <View style={styles.sheet}>
              {/* Handle */}
              <View style={styles.handle} />

              {/* Header */}
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{t('components.collectionPicker.chooseCollection')}</Text>
                {!showNewInput && (
                  <TouchableOpacity
                    onPress={() => setShowNewInput(true)}
                    style={styles.newBtn}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="add" size={13} color={T.violet} />
                    <Text style={styles.newBtnText}>{t('components.collectionPicker.new')}</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Inline creation form */}
              {showNewInput && (
                <View style={styles.newRow}>
                  <TextInput
                    value={newName}
                    onChangeText={setNewName}
                    onSubmitEditing={handleCreate}
                    placeholder={t('common.collectionName')}
                    placeholderTextColor={T.ink3}
                    autoFocus
                    style={styles.newInput}
                    editable={!creating}
                  />
                  <Button label={creating ? t('components.collectionPicker.creating') : t('components.collectionPicker.create')} variant="primary" disabled={creating || !newName.trim()} loading={creating} onPress={handleCreate} />
                  <TouchableOpacity
                    onPress={() => {
                      setShowNewInput(false);
                      setNewName('');
                    }}
                    style={styles.cancelNewBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  >
                    <Ionicons name="close" size={14} color={T.ink2} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Options list */}
              {loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="small" color={T.violet} />
                </View>
              ) : (
                <View style={styles.listContainer}>
                  {/* No collection option */}
                  <Pressable
                    style={[
                      styles.option,
                      selectedId === null && styles.optionSelected,
                    ]}
                    onPress={() => {
                      onSelect(null);
                      close();
                    }}
                  >
                    <View style={styles.noIconBox}>
                      <Ionicons name="close" size={12} color={T.ink2} />
                    </View>
                    <Text style={styles.optionText}>{t('components.collectionPicker.noCollection')}</Text>
                    {selectedId === null && (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={T.violet}
                      />
                    )}
                  </Pressable>

                  {/* Collection items */}
                  {collections.map((col, idx) => (
                    <Pressable
                      key={col.id}
                      style={[
                        styles.option,
                        selectedId === col.id && styles.optionSelected,
                      ]}
                      onPress={() => {
                        onSelect(col.id);
                        close();
                      }}
                    >
                      <Text style={styles.collectionIcon}>
                        {getIcon(idx)}
                      </Text>
                      <Text
                        style={[styles.optionText, styles.optionName]}
                      >
                        {col.name}
                      </Text>
                      {selectedId === col.id && (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={T.violet}
                        />
                      )}
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}
