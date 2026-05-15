import React, { useEffect, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { Collection } from '../interfaces/interfaces';
import { getCollections, createCollection } from '../utils/db';
import { useSafeInsets } from '../utils/responsive';

const COLLECTION_ICONS = ['📚', '🧪', '🎨', '📥', '📁', '🗂️', '🔖', '💡', '🎯', '📦'];

interface CollectionPickerProps {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function CollectionPicker({ selectedId, onSelect }: CollectionPickerProps) {
  const [visible, setVisible] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [showNewInput, setShowNewInput] = useState(false);
  const { bottom } = useSafeInsets();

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
            <Ionicons name="add" size={14} color={N.inkMuted} />
            <Text style={[styles.triggerText, styles.triggerPlaceholder]}>
              Add to collection
            </Text>
          </>
        )}
        <Ionicons name="chevron-forward" size={12} color={N.inkFaint} />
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
                <Text style={styles.sheetTitle}>Choose collection</Text>
                {!showNewInput && (
                  <TouchableOpacity
                    onPress={() => setShowNewInput(true)}
                    style={styles.newBtn}
                    activeOpacity={0.6}
                  >
                    <Ionicons name="add" size={13} color={N.accent} />
                    <Text style={styles.newBtnText}>New</Text>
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
                    placeholder="Collection name"
                    placeholderTextColor={N.inkFaint}
                    autoFocus
                    style={styles.newInput}
                    editable={!creating}
                  />
                  <TouchableOpacity
                    onPress={handleCreate}
                    disabled={creating || !newName.trim()}
                    style={[
                      styles.createBtn,
                      (!newName.trim() || creating) && styles.createBtnDisabled,
                    ]}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.createBtnText}>
                      {creating ? '…' : 'Create'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setShowNewInput(false);
                      setNewName('');
                    }}
                    style={styles.cancelNewBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  >
                    <Ionicons name="close" size={14} color={N.inkMuted} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Options list */}
              {loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="small" color={N.accent} />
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
                      <Ionicons name="close" size={12} color={N.inkMuted} />
                    </View>
                    <Text style={styles.optionText}>No collection</Text>
                    {selectedId === null && (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={N.accent}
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
                          color={N.accent}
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

const styles = StyleSheet.create({
  trigger: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: N.panel,
  },
  triggerIcon: {
    fontSize: 16,
    lineHeight: 20,
  },
  triggerText: {
    flex: 1,
    fontSize: 14,
    color: N.ink,
    fontWeight: '500',
  },
  triggerPlaceholder: {
    color: N.inkMuted,
    fontWeight: '400',
  },

  // Modal overlay
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    //backgroundColor: 'rgba(15,15,15,0.4)', (intentional)
  },
  sheetContainer: {
    width: '100%',
    backgroundColor: N.bg,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  sheet: {
    backgroundColor: N.bg,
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
    backgroundColor: N.ruleStrong,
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
    color: N.ink,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  newBtnText: {
    fontSize: 13,
    color: N.accent,
    fontWeight: '500',
  },

  // New collection inline form
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: N.panel,
    borderRadius: 6,
    marginBottom: 10,
  },
  newInput: {
    flex: 1,
    fontSize: 13,
    color: N.ink,
    borderWidth: 1,
    borderColor: N.ruleStrong,
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: N.bg,
  },
  createBtn: {
    backgroundColor: N.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 4,
  },
  createBtnDisabled: {
    backgroundColor: N.ruleStrong,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: N.bg,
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
    backgroundColor: N.hover,
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    color: N.ink,
  },
  optionName: {
    fontWeight: '500',
  },
  noIconBox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: N.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionIcon: {
    fontSize: 18,
    lineHeight: 24,
    width: 24,
    textAlign: 'center',
  },
});