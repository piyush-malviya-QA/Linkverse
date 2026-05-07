import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { Link } from '../interfaces/interfaces';
import { N } from '../constants/theme';

interface LinkRowProps {
  link: Link;
  onOpen: (id: string) => void;
  onArchive: (id: string) => void;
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

export const LinkCard: React.FC<LinkRowProps> = ({ link, onOpen, onArchive }) => {
  const swipeableRef = useRef<Swipeable>(null);
  const isArchived = link.state === 'archived';
  const savedAt = getSavedAtLabel(link.createdAt);
  const firstTag = link.tags?.[0];

  const isFaviconUrl = link.favicon?.startsWith('http');

  const renderRightActions = () => (
    <TouchableOpacity
      onPress={() => {
        swipeableRef.current?.close();
        onArchive(link.id);
      }}
      style={styles.archiveAction}
    >
      <Ionicons name={isArchived ? 'arrow-undo-outline' : 'archive-outline'} size={18} color="#fff" />
      <Text style={styles.archiveLabel}>{isArchived ? 'Restore' : 'Archive'}</Text>
    </TouchableOpacity>
  );

  return (
    <Swipeable
      ref={swipeableRef}
      renderRightActions={renderRightActions}
      rightThreshold={60}
      overshootRight={false}
    >
      <TouchableOpacity onPress={() => onOpen(link.id)} activeOpacity={0.75} style={styles.row}>
        {/* Favicon tile */}
        <View style={styles.faviconTile}>
          {isFaviconUrl ? (
            <Image source={{ uri: link.favicon! }} style={styles.faviconImg} resizeMode="cover" />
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
            <Text style={styles.title} numberOfLines={1}>
              {link.title}
            </Text>
          </View>
          <Text style={styles.meta} numberOfLines={1}>
            {link.domain}
            <Text style={styles.dot}> · </Text>
            {savedAt}
          </Text>
        </View>

        {/* Tag chip */}
        {firstTag && (
          <View style={[styles.tagChip, { backgroundColor: tagColor(firstTag).bg }]}>
            <Text style={[styles.tagText, { color: tagColor(firstTag).fg }]}>{firstTag}</Text>
          </View>
        )}
      </TouchableOpacity>
    </Swipeable>
  );
};

const styles = StyleSheet.create({
  archiveAction: {
    backgroundColor: N.archive,
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    gap: 4,
  },
  archiveLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
  row: {
    backgroundColor: N.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    gap: 12,
  },
  faviconTile: {
    width: 44,
    height: 44,
    borderRadius: 6,
    backgroundColor: N.panel,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faviconImg: {
    width: 28,
    height: 28,
    borderRadius: 4,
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
  },
  meta: {
    fontSize: 14,
    color: N.inkMuted,
    marginTop: 3,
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
