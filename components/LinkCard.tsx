import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Link } from '../interfaces/interfaces';
import { DARK } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { useResponsiveSize } from '../utils/responsive';
import { decodeHtmlEntities } from '../utils/decodeHtmlEntities';
import { imageSource } from '../utils/imageHeaders';
import { useRefreshableImage } from '../hooks/useRefreshableImage';
import i18n from '../locales';

interface LinkRowProps {
  link: Link;
  onOpen: (id: string) => void;
  onTogglePin?: (id: string) => void;
}

const TAG_COLORS: Record<string, { bg: string; fg: string }> = {
  craft: { bg: 'rgba(245,158,11,0.15)', fg: '#FCD34D' },
  longread: { bg: 'rgba(14,165,233,0.15)', fg: '#7DD3FC' },
  essay: { bg: 'rgba(139,92,246,0.15)', fg: '#A78BFA' },
  ml: { bg: 'rgba(52,211,153,0.12)', fg: '#34D399' },
  research: { bg: 'rgba(14,165,233,0.15)', fg: '#7DD3FC' },
  design: { bg: 'rgba(236,72,153,0.15)', fg: '#F0ABFC' },
  reference: { bg: DARK.surface, fg: DARK.ink2 },
};

const tagColor = (t: string) => TAG_COLORS[t] || { bg: DARK.surface, fg: DARK.ink2 };

export function getSavedDay(createdAt: string): 'today' | 'yesterday' | 'week' | 'older' {
  const saved = new Date(createdAt);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86400000);
  const weekStart = new Date(todayStart.getTime() - 7 * 86400000);

  if (saved >= todayStart) return 'today';
  if (saved >= yesterdayStart) return 'yesterday';
  if (saved >= weekStart) return 'week';
  return 'older';
}

export function getSavedAtLabel(createdAt: string): string {
  const day = getSavedDay(createdAt);
  const saved = new Date(createdAt);
  if (day === 'today') {
    return saved.toLocaleTimeString(i18n.language || 'en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (day === 'yesterday') return i18n.t('components.linkRow.yesterday');
  return saved.toLocaleDateString(i18n.language || 'en-US', { month: 'short', day: 'numeric' });
}

export const LinkCard: React.FC<LinkRowProps> = ({ link, onOpen }) => {
  const { scale } = useResponsiveSize();
  const T = useTheme();
  const { uri: imageUri, onError: onImageError } = useRefreshableImage(link);
  const savedAt = getSavedAtLabel(link.createdAt);
  const platformLabel = link.platform || link.domain;
  const faviconServiceUri = `https://www.google.com/s2/favicons?domain=${link.domain}&sz=28`;

  const isFallback = !link.title || link.title === 'Link';
  const displayUrl = link.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

  const styles = useMemo(() => StyleSheet.create({
    row: {
      backgroundColor: T.screen,
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 10,
      gap: 12,
      borderWidth: 1,
      borderColor: T.hairline,
      marginBottom: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 3,
      elevation: 1,
    },
    faviconTile: {
      width: 80,
      height: 80,
      borderRadius: 8,
      backgroundColor: '#faf9f7',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      overflow: 'hidden',
    },
    faviconImg: {
      width: 80,
      height: 80,
      borderRadius: 8,
    },
    faviconEmoji: {
      fontSize: 29,
    },
    content: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    pinIcon: {
      flexShrink: 0,
    },
    title: {
      fontSize: 16,
      fontWeight: '600',
      color: T.ink,
      lineHeight: 21,
      flex: 1,
      marginBottom: 5,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    faviconIcon: {
      width: 14,
      height: 14,
      borderRadius: 2,
      flexShrink: 0,
    },
    meta: {
      fontSize: 13,
      color: T.ink2,
      flexShrink: 1,
    },
    dot: {
      color: T.ink3,
    },
    tagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 5,
    },
    tagChip: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 5,
      flexShrink: 0,
      borderWidth: 0.5,
      borderColor: 'rgba(0,0,0,0.08)',
    },
    tagText: {
      fontSize: 12,
      fontWeight: '500',
      lineHeight: 16,
    },
    fallbackContent: {
      flex: 1,
      minWidth: 0,
      paddingVertical: 4,
    },
    fallbackUrl: {
      fontSize: 14,
      color: T.ink2,
      lineHeight: 20,
      marginBottom: 6,
    },
  }), [T]);

  if (isFallback) {
    return (
      <TouchableOpacity onPress={() => onOpen(link.id)} activeOpacity={0.75} style={styles.row}>
        <View style={styles.fallbackContent}>
          <Text style={styles.fallbackUrl} numberOfLines={2}>
            {displayUrl}
          </Text>
          <View style={styles.metaRow}>
            <Image source={{ uri: faviconServiceUri }} style={[styles.faviconIcon, { width: scale(14), height: scale(14) }]} />
            <Text style={styles.meta} numberOfLines={1}>
              {platformLabel}
              <Text style={styles.dot}> · </Text>
              {savedAt}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  const primaryThumbnail = imageUri || link.favicon;
  const thumbnailUri = primaryThumbnail?.startsWith('http') ? primaryThumbnail : null;

  return (
    <TouchableOpacity onPress={() => onOpen(link.id)} activeOpacity={0.75} style={styles.row}>
        <View style={[styles.faviconTile, { width: scale(80), height: scale(80) }]}>
          {thumbnailUri ? (
            <Image
              source={imageSource(thumbnailUri)}
              style={[styles.faviconImg, { width: scale(80), height: scale(80) }]}
              contentFit="cover"
              onError={thumbnailUri === imageUri ? onImageError : undefined}
            />
          ) : (
            <Text style={styles.faviconEmoji}>{link.favicon || '🔗'}</Text>
          )}
        </View>

        <View style={styles.content}>
          <View style={styles.titleRow}>
            {link.pinned && (
              <Ionicons name="star" size={11} color={'#FBBF24'} style={styles.pinIcon} />
            )}
            <Text style={styles.title} numberOfLines={2}>
              {decodeHtmlEntities(link.title)}
            </Text>
          </View>
          {link.tags && link.tags.length > 0 && (
            <View style={styles.tagRow}>
              {link.tags.map(tag => (
                <View key={tag} style={[styles.tagChip, { backgroundColor: tagColor(tag).bg }]}>
                  <Text style={[styles.tagText, { color: tagColor(tag).fg }]}>{tag}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={styles.metaRow}>
            <Image source={{ uri: faviconServiceUri }} style={[styles.faviconIcon, { width: scale(14), height: scale(14) }]} />
            <Text style={styles.meta} numberOfLines={1}>
              {platformLabel}
              <Text style={styles.dot}> · </Text>
              {savedAt}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
  );
};


export default LinkCard;
