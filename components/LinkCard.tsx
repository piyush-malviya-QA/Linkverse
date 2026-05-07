import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link } from '../interfaces/interfaces';
import { N } from '../constants/theme';

interface LinkRowProps {
  link: Link;
  onOpen: (id: string) => void;
  onTogglePin?: (id: string) => void;
}

const TAG_COLORS: Record<string, { bg: string; fg: string }> = {
  craft: { bg: N.tagOrange, fg: N.tagOrangeText },
  longread: { bg: N.tagBlue, fg: N.tagBlueText },
  essay: { bg: N.tagPurple, fg: N.tagPurpleText },
  ml: { bg: N.tagGreen, fg: N.tagGreenText },
  research: { bg: N.tagBlue, fg: N.tagBlueText },
  design: { bg: N.tagPink, fg: N.tagPinkText },
  reference: { bg: N.panel, fg: N.inkMuted },
};

const tagColor = (t: string) => TAG_COLORS[t] || { bg: N.panel, fg: N.inkMuted };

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
    return saved.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (day === 'yesterday') return 'Yesterday';
  return saved.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const LinkCard: React.FC<LinkRowProps> = ({ link, onOpen }) => {
  const savedAt = getSavedAtLabel(link.createdAt);
  const firstTag = link.tags?.[0];

  const thumbnailUri = link.image || (link.favicon?.startsWith('http') ? link.favicon : null);
  const platformLabel = link.platform || link.domain;
  const faviconServiceUri = `https://www.google.com/s2/favicons?domain=${link.domain}&sz=28`;

  return (
    <TouchableOpacity onPress={() => onOpen(link.id)} activeOpacity={0.75} style={styles.row}>
        {/* Thumbnail / favicon tile */}
        <View style={styles.faviconTile}>
          {thumbnailUri ? (
            <Image source={{ uri: thumbnailUri }} style={styles.faviconImg} resizeMode="cover" />
          ) : (
            <Text style={styles.faviconEmoji}>{link.favicon || '🔗'}</Text>
          )}
        </View>

        {/* Content */}
        <View style={styles.content}>
          <View style={styles.titleRow}>
            {link.pinned && (
              <Ionicons name="star" size={11} color={N.pinYellowText} style={styles.pinIcon} />
            )}
            <Text style={styles.title} numberOfLines={2}>
              {link.title}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Image source={{ uri: faviconServiceUri }} style={styles.faviconIcon} />
            <Text style={styles.meta} numberOfLines={1}>
              {platformLabel}
              <Text style={styles.dot}> · </Text>
              {savedAt}
            </Text>
          </View>
        </View>

        {/* Tag chip */}
        {firstTag && (
          <View style={[styles.tagChip, { backgroundColor: tagColor(firstTag).bg }]}>
            <Text style={[styles.tagText, { color: tagColor(firstTag).fg }]}>{firstTag}</Text>
          </View>
        )}
      </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  row: {
    backgroundColor: N.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    gap: 12,
    borderWidth: 1,
    borderColor: N.rule,
    marginBottom: 12,
  },
  faviconTile: {
    width: 80,
    height: 80,
    borderRadius: 6,
    backgroundColor: N.panel,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faviconImg: {
    width: 80,
    height: 80,
    borderRadius: 6,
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
    fontSize: 18,
    fontWeight: '600',
    color: N.ink,
    lineHeight: 20,
    flex: 1,
    marginBottom: 6,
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
    fontSize: 14,
    color: N.inkMuted,
    flexShrink: 1,
  },
  dot: {
    color: N.inkFaint,
  },
  tagChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    flexShrink: 0,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 16,
  },
});

export default LinkCard;
