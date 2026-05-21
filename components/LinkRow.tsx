import { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link } from '../interfaces/interfaces';
import { N, MONO } from '../constants/theme';
import LetterFavicon from './LetterFavicon';
import StatusDot from './StatusDot';
import TagChip from './TagChip';
import DotPopover from './DotPopover';

function getSavedAtLabel(createdAt: string): string {
  const saved = new Date(createdAt);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86400000);

  if (saved >= todayStart) {
    return saved.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (saved >= yesterdayStart) return 'Yesterday';
  return saved.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface Props {
  link: Link;
  onPress: () => void;
  onOpen?: () => void;
  onPin?: () => void;
  onArchive?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  isPinned?: boolean;
  selected?: boolean;
}

export default function LinkRow({
  link,
  onPress,
  onOpen,
  onPin,
  onArchive,
  onShare,
  onDelete,
  isPinned,
  selected,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const timeLabel = getSavedAtLabel(link.createdAt);

  const hasActions = onPin || onArchive || onShare || onDelete;

  const actions = [
    onPin && {
      icon: (isPinned ? 'star' : 'star-outline') as keyof typeof Ionicons.glyphMap,
      label: isPinned ? 'Unpin' : 'Pin',
      onPress: () => {
        onPin();
        setMenuOpen(false);
      },
    },
    onArchive && {
      icon: 'archive-outline' as keyof typeof Ionicons.glyphMap,
      label: 'Archive',
      onPress: () => {
        onArchive();
        setMenuOpen(false);
      },
    },
    onShare && {
      icon: 'share-outline' as keyof typeof Ionicons.glyphMap,
      label: 'Share',
      onPress: () => {
        onShare();
        setMenuOpen(false);
      },
    },
    onDelete && {
      icon: 'trash-outline' as keyof typeof Ionicons.glyphMap,
      label: 'Delete',
      danger: true,
      onPress: () => {
        onDelete();
        setMenuOpen(false);
      },
    },
  ].filter(Boolean) as import('./DotPopover').DotPopoverAction[];

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingLeft: 16,
        paddingRight: 10,
        paddingVertical: 12,
        minHeight: 60,
        borderBottomWidth: 1,
        borderBottomColor: N.line,
        backgroundColor: selected ? N.selected : N.canvas,
        overflow: 'visible',
        zIndex: menuOpen ? 999 : 0,
        elevation: menuOpen ? 16 : 0,
      }}
    >
      <LetterFavicon domain={link.domain} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14,
            fontWeight: '500',
            color: N.text,
            letterSpacing: -0.01 * 14,
            lineHeight: 14 * 1.3,
            marginBottom: 3,
          }}
        >
          {link.title || link.url}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <StatusDot status={link.status === 'ok' ? 'alive' : link.status === 'dead' ? 'dead' : 'unknown'} />
          <Text style={{ fontSize: 12, color: N.muted, fontFamily: MONO }}>{link.domain}</Text>
          <Text style={{ fontSize: 11, color: N.faint, fontFamily: MONO }}>{timeLabel}</Text>
        </View>
        {link.tags && link.tags.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
            {link.tags.map((tag) => (
              <TagChip key={tag} label={tag} />
            ))}
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, width: 28, position: 'relative' }}>
        {onOpen && (
          <TouchableOpacity onPress={onOpen} activeOpacity={0.7} style={{ width: 28, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="open-outline" size={15} color={N.accent} />
          </TouchableOpacity>
        )}
        {hasActions && (
          <TouchableOpacity
            onPress={() => setMenuOpen(v => !v)}
            activeOpacity={0.7}
            style={{ width: 28, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: menuOpen ? N.panel2 : 'transparent' }}
          >
            <Ionicons name="ellipsis-vertical" size={15} color={menuOpen ? N.text2 : N.faint} />
          </TouchableOpacity>
        )}
        <DotPopover visible={menuOpen} actions={actions} />
      </View>
    </TouchableOpacity>
  );
}
