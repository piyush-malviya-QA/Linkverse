import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';
import { Collection } from '../interfaces/interfaces';
import { getCollections } from '../utils/db';
import { SwipeableSheet } from './SwipeableSheet';

interface Props {
  visible: boolean;
  onClose: () => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function DefaultCollectionSheet({ visible, onClose, selectedId, onSelect }: Props) {
  const { t } = useTranslation();
  const T = useTheme();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    getCollections()
      .then(setCollections)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [visible]);

  const handleSelect = (id: string | null) => {
    onSelect(id);
    onClose();
  };

  const styles = useMemo(() => StyleSheet.create({
    sheet: {
      backgroundColor: T.screen,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      paddingHorizontal: 16,
      paddingBottom: 40,
    },
    handle: {
      width: 36,
      height: 4,
      backgroundColor: T.hairlineStrong,
      borderRadius: 2,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 14,
    },
    title: {
      fontSize: 16,
      fontWeight: '600',
      color: T.ink,
      marginBottom: 12,
    },
    loading: {
      paddingVertical: 40,
      alignItems: 'center',
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      justifyContent: 'space-between',
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: 6,
      marginBottom: 2,
    },
    optionSelected: {
      backgroundColor: T.surface2,
    },
    optionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    optionText: {
      fontSize: 14,
      color: T.ink,
    },
    optionTextSelected: {
      fontWeight: '600',
      color: T.violet,
    },
  }), [T]);

  return (
    <SwipeableSheet visible={visible} onClose={onClose} sheetStyle={styles.sheet}>
      <View style={styles.handle} />
      <Text style={styles.title}>{t('profile.chooseDefaultCollection')}</Text>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={T.violet} />
        </View>
      ) : (
        <>
          <TouchableOpacity
            style={[styles.option, selectedId === null && styles.optionSelected]}
            onPress={() => handleSelect(null)}
            activeOpacity={0.7}
          >
            <View style={styles.optionLeft}>
              <Ionicons name="close-circle-outline" size={18} color={T.ink3} />
              <Text style={[styles.optionText, selectedId === null && styles.optionTextSelected]}>
                {t('profile.noDefaultCollection')}
              </Text>
            </View>
            {selectedId === null && <Ionicons name="checkmark" size={16} color={T.violet} />}
          </TouchableOpacity>

          {collections.map((col) => (
            <TouchableOpacity
              key={col.id}
              style={[styles.option, selectedId === col.id && styles.optionSelected]}
              onPress={() => handleSelect(col.id)}
              activeOpacity={0.7}
            >
              <View style={styles.optionLeft}>
                <Ionicons name="folder-outline" size={18} color={col.color || T.ink3} />
                <Text
                  style={[styles.optionText, selectedId === col.id && styles.optionTextSelected]}
                  numberOfLines={1}
                >
                  {col.name}
                </Text>
              </View>
              {selectedId === col.id && <Ionicons name="checkmark" size={16} color={T.violet} />}
            </TouchableOpacity>
          ))}
        </>
      )}
    </SwipeableSheet>
  );
}
