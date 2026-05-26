import { useState } from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Link } from '../interfaces/interfaces';
import { N, MONO } from '../constants/theme';
import LetterFavicon from './LetterFavicon';
import StatusDot from './StatusDot';
import TagChip from './TagChip';
import DotPopover from './DotPopover';
import i18n from '../locales';

interface Props {
  link: Link;
  onPress: () => void;
  onOpen?: () => void;
  onPin?: () => void;
  onArchive?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  onMarkDone?: () => void;
  onReplay?: () => void;
  onSnooze?: () => void;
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
  onMarkDone,
  onReplay,
  onSnooze,
  isPinned,
  selected,
}: Props) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [faviconError, setFaviconError] = useState(false);

  const isSvg = (uri?: string | null) => !!uri && uri.toLowerCase().includes('.svg');
  const faviconUri = (!isSvg(link.favicon) && link.favicon?.startsWith('http')) ? link.favicon : null;
  const showFavicon = faviconUri && !faviconError;

  function getSavedAtLabel(createdAt: string): string {
    const saved = new Date(createdAt);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart.getTime() - 86400000);
    if (saved >= todayStart) {
      return saved.toLocaleTimeString(i18n.language || 'en-US', { hour: 'numeric', minute: '2-digit' });
    }
    if (saved >= yesterdayStart) return t('components.linkRow.yesterday');
    return saved.toLocaleDateString(i18n.language || 'en-US', { month: 'short', day: 'numeric' });
  }

  const timeLabel = getSavedAtLabel(link.createdAt);

  const hasActions = onPin || onArchive || onShare || onDelete || onMarkDone || onReplay || onSnooze;

  const actions = [
    onMarkDone && {
      icon: 'checkmark-circle-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.done'),
      onPress: () => {
        onMarkDone();
        setMenuOpen(false);
      },
    },
    onReplay && {
      icon: 'repeat-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.skip'),
      onPress: () => {
        onReplay();
        setMenuOpen(false);
      },
    },
    onSnooze && {
      icon: 'time-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.snooze'),
      onPress: () => {
        onSnooze();
        setMenuOpen(false);
      },
    },
    onPin && {
      icon: (isPinned ? 'star' : 'star-outline') as keyof typeof Ionicons.glyphMap,
      label: t(isPinned ? 'components.linkRow.unpin' : 'components.linkRow.pin'),
      onPress: () => {
        onPin();
        setMenuOpen(false);
      },
    },
    onArchive && {
      icon: 'archive-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.archive'),
      onPress: () => {
        onArchive();
        setMenuOpen(false);
      },
    },
    onShare && {
      icon: 'share-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.share'),
      onPress: () => {
        onShare();
        setMenuOpen(false);
      },
    },
    onDelete && {
      icon: 'trash-outline' as keyof typeof Ionicons.glyphMap,
      label: t('components.linkRow.delete'),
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
      {link.platformIcon ? (
        <View style={{
          width: 46,
          height: 46,
          borderRadius: 12,
          backgroundColor: N.panel,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Ionicons name={link.platformIcon as keyof typeof Ionicons.glyphMap} size={24} color={N.muted} />
        </View>
      ) : showFavicon ? (
        <View style={{
          width: 46,
          height: 46,
          borderRadius: 12,
          backgroundColor: N.panel,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}>
          <Image
            source={{ uri: faviconUri }}
            style={{ width: 28, height: 28 }}
            resizeMode="contain"
            onError={() => setFaviconError(true)}
          />
        </View>
      ) : (
        <LetterFavicon domain={link.domain} size={46} />
      )}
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
          <StatusDot
            status={link.status === 'ok' ? 'alive' : link.status === 'dead' ? 'dead' : 'unknown'}
            errorDetail={link.errorDetail}
          />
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
