import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { Collection } from '../interfaces/interfaces';
import { getCollections, createCollection } from '../utils/db';

const COLORS = ['#2563eb', '#059669', '#7c3aed', '#ea580c', '#db2777', '#ca8a04'];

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
    if (visible) fetchCollections();
  }, [visible]);

  const selected = collections.find(c => c.id === selectedId);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const color = COLORS[collections.length % COLORS.length];
      const col = await createCollection(name, color);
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

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setVisible(true)}
        activeOpacity={0.7}
      >
        <Ionicons name={selectedId ? 'folder' : 'folder-open-outline'} size={18} color={selected ? (selected.color || N.accent) : N.inkFaint} />
        <Text style={[styles.triggerText, !selectedId && styles.triggerPlaceholder]}>
          {selected ? selected.name : 'No collection'}
        </Text>
        <Ionicons name="chevron-down" size={16} color={N.inkFaint} />
      </TouchableOpacity>

      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={() => setVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => { setVisible(false); Keyboard.dismiss(); }}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrapper}
        >
          <View style={styles.sheet}>
            <View style={styles.handle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Collection</Text>
              <TouchableOpacity onPress={() => setVisible(false)}>
                <Ionicons name="close" size={22} color={N.inkMuted} />
              </TouchableOpacity>
            </View>

            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator size="small" color={N.accent} />
              </View>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.option, !selectedId && styles.optionSelected]}
                  onPress={() => { onSelect(null); setVisible(false); }}
                >
                  <Ionicons name="folder-open-outline" size={18} color={N.inkFaint} />
                  <Text style={styles.optionText}>None</Text>
                  {!selectedId && <Ionicons name="checkmark" size={18} color={N.accent} style={styles.check} />}
                </TouchableOpacity>

                {collections.map(col => (
                  <TouchableOpacity
                    key={col.id}
                    style={[styles.option, selectedId === col.id && styles.optionSelected]}
                    onPress={() => { onSelect(col.id); setVisible(false); }}
                  >
                    <View style={[styles.dot, { backgroundColor: col.color || N.accent }]} />
                    <Text style={styles.optionText}>{col.name}</Text>
                    {selectedId === col.id && <Ionicons name="checkmark" size={18} color={N.accent} style={styles.check} />}
                  </TouchableOpacity>
                ))}

                {showNewInput ? (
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
                    <TouchableOpacity onPress={handleCreate} disabled={creating || !newName.trim()}>
                      <Text style={[styles.newBtn, (creating || !newName.trim()) && styles.newBtnDisabled]}>
                        {creating ? '…' : 'Create'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.newOption} onPress={() => setShowNewInput(true)}>
                    <Ionicons name="add" size={18} color={N.accent} />
                    <Text style={styles.newOptionText}>New collection</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: N.panel,
  },
  triggerText: {
    flex: 1,
    fontSize: 15,
    color: N.ink,
    fontWeight: '500',
  },
  triggerPlaceholder: {
    color: N.inkFaint,
    fontWeight: '400',
  },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  sheetWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: Platform.OS === 'ios' ? 36 : 20,
    maxHeight: '70%' as any,
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: N.ruleStrong,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 10,
  },

  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: N.ink,
  },

  loading: {
    paddingVertical: 40,
    alignItems: 'center',
  },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  optionSelected: {
    backgroundColor: N.accentSoft,
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    color: N.ink,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 4,
  },
  check: {
    flexShrink: 0,
  },

  newOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  newOptionText: {
    fontSize: 15,
    color: N.accent,
    fontWeight: '500',
  },

  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  newInput: {
    flex: 1,
    fontSize: 15,
    color: N.ink,
    borderWidth: 1,
    borderColor: N.rule,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: N.panel,
  },
  newBtn: {
    fontSize: 15,
    fontWeight: '600',
    color: N.accent,
  },
  newBtnDisabled: {
    color: N.inkFaint,
  },
});
