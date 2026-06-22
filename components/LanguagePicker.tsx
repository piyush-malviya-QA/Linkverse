import React, { useState, useMemo } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';
import { AVAILABLE_LANGUAGES, changeLanguage } from '../locales';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function LanguagePicker({ visible, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const T = useTheme();

  const handleSelect = async (code: string) => {
    await changeLanguage(code);
    onClose();
  };

  const styles = useMemo(() => StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    sheet: {
      backgroundColor: T.screen,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      paddingHorizontal: 16,
      paddingBottom: 40,
      maxHeight: '50%',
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
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: 6,
      marginBottom: 2,
    },
    optionSelected: {
      backgroundColor: T.surface2,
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
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{t('languagePicker.title')}</Text>
          {AVAILABLE_LANGUAGES.map((lang) => (
            <TouchableOpacity
              key={lang.code}
              style={[
                styles.option,
                i18n.language === lang.code && styles.optionSelected,
              ]}
              onPress={() => handleSelect(lang.code)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.optionText,
                  i18n.language === lang.code && styles.optionTextSelected,
                ]}
              >
                {lang.name}
              </Text>
              {i18n.language === lang.code && (
                <Ionicons name="checkmark" size={16} color={T.violet} />
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}
