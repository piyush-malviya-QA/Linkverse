import { memo, useRef, useState } from 'react';
import { Dimensions, View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Link } from '../interfaces/interfaces';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { imageSource } from '../utils/imageHeaders';
import LetterFavicon from './LetterFavicon';
import StatusDot from './StatusDot';
import TagChip from './TagChip';
import DotPopover from './DotPopover';
import { TAB_BAR_HEIGHT } from './CustomTabBar';
import i18n from '../locales';

const MENU_ITEM_HEIGHT = 56;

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

function LinkRow({
  link, onPress, onOpen, onPin, onArchive, onShare, onDelete,
  onMarkDone, onReplay, onSnooze, isPinned, selected,
}: Props) {
  const { t } = useTranslation();
  const T = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [faviconError, setFaviconError] = useState(false);
  const dotsRef = useRef<View>(null);

  const faviconUri = link.favicon?.startsWith('http') ? link.favicon : null;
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
    onMarkDone && { icon: 'checkmark-circle-outline' as any, label: t('components.linkRow.done'),    onPress: () => { onMarkDone(); setMenuOpen(false); } },
    onReplay   && { icon: 'repeat-outline' as any,           label: t('components.linkRow.skip'),    onPress: () => { onReplay();   setMenuOpen(false); } },
    onSnooze   && { icon: 'time-outline' as any,             label: t('components.linkRow.snooze'),  onPress: () => { onSnooze();   setMenuOpen(false); } },
    onPin      && { icon: (isPinned ? 'star' : 'star-outline') as any, label: t(isPinned ? 'components.linkRow.unpin' : 'components.linkRow.pin'), onPress: () => { onPin(); setMenuOpen(false); } },
    onArchive  && { icon: 'archive-outline' as any,          label: t('components.linkRow.archive'), onPress: () => { onArchive(); setMenuOpen(false); } },
    onShare    && { icon: 'share-outline' as any,            label: t('components.linkRow.share'),   onPress: () => { onShare();   setMenuOpen(false); } },
    onDelete   && { icon: 'trash-outline' as any,            label: t('components.linkRow.delete'),  danger: true, onPress: () => { onDelete(); setMenuOpen(false); } },
  ].filter(Boolean) as import('./DotPopover').DotPopoverAction[];

  function toggleMenu() {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    // Always open the menu. Positioning (up/down) is a secondary refinement
    // that must never block the menu from appearing at all — if measureInWindow
    // never calls back (ref not ready, timing edge case, etc.) the menu should
    // still show using the default downward placement instead of doing nothing.
    setMenuOpen(true);
    dotsRef.current?.measureInWindow((_x, y, _width, height) => {
      const screenHeight = Dimensions.get('window').height;
      const menuHeight = actions.length * MENU_ITEM_HEIGHT + 2;
      // Note: TAB_BAR_HEIGHT is subtracted unconditionally even on screens
      // that don't render the tab bar (e.g. resurface.tsx, a stack-pushed
      // screen). That can under-estimate space and pick "openUpward" when
      // it isn't needed. Not fixed here — flooring at 0 just guards against
      // a negative comparison value; a real fix needs a prop telling this
      // component whether the tab bar is present on the current screen.
      const spaceBelow = Math.max(0, screenHeight - insets.bottom - TAB_BAR_HEIGHT - (y + height));
      setOpenUpward(spaceBelow < menuHeight);
    });
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 11,
        paddingHorizontal: 12,
        borderRadius: 16,
        backgroundColor: selected ? T.surface2 : T.surface,
        borderWidth: 1,
        borderColor: T.hairline,
        marginBottom: 8,
        overflow: 'visible',
        zIndex: menuOpen ? 999 : 0,
        elevation: menuOpen ? 16 : 0,
        position: 'relative',
      }}
    >
      {isPinned && (
        <View style={{
          position: 'absolute',
          top: -1,
          left: 18,
          width: 16,
          height: 10,
          borderBottomLeftRadius: 5,
          borderBottomRightRadius: 5,
          backgroundColor: T.violetDeep,
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2,
        }}>
          <Ionicons name="star" size={6} color="#fff" />
        </View>
      )}

      {showFavicon ? (
        <View style={{
          width: 42, height: 42, borderRadius: 13,
          backgroundColor: T.surface2,
          alignItems: 'center', justifyContent: 'center',
          overflow: 'hidden', flexShrink: 0,
        }}>
          <Image
            source={imageSource(faviconUri!)}
            recyclingKey={link.id}
            style={{ width: 26, height: 26 }}
            contentFit="contain"
            onError={() => setFaviconError(true)}
          />
        </View>
      ) : (
        <LetterFavicon domain={link.domain} size={42} />
      )}

      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14, fontWeight: '600', color: T.ink,
            lineHeight: 14 * 1.32, marginBottom: 4,
          }}
        >
          {link.title || link.url}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <StatusDot
            status={link.status === 'ok' ? 'alive' : link.status === 'dead' ? 'dead' : 'unknown'}
            errorDetail={link.errorDetail}
          />
          <Text style={{ fontSize: 9.5, color: T.ink3, fontFamily: MONO, letterSpacing: 0.5 }}>
            {link.domain} · {timeLabel}
          </Text>
        </View>
        {link.tags && link.tags.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
            {link.tags.map(tag => <TagChip key={tag} label={tag} />)}
          </View>
        )}
      </View>

      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 4,
        flexShrink: 0, position: 'relative',
      }}>
        {onOpen && (
          <TouchableOpacity onPress={onOpen} activeOpacity={0.7}
            style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-up-right-box-outline" size={15} color={T.ink3} />
          </TouchableOpacity>
        )}
        {hasActions && (
          <TouchableOpacity
            ref={dotsRef}
            onPress={toggleMenu}
            activeOpacity={0.7}
            style={{
              width: 30, height: 30, borderRadius: 9,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: menuOpen ? T.surface2 : 'transparent',
            }}
          >
            <Ionicons name="ellipsis-vertical" size={15} color={menuOpen ? T.ink2 : T.ink3} />
          </TouchableOpacity>
        )}
        <DotPopover visible={menuOpen} actions={actions} openUpward={openUpward} />
      </View>
    </TouchableOpacity>
  );
}

// Every caller (index.tsx, search.tsx, resurface.tsx, collection/[id].tsx,
// LinkCard.tsx) passes freshly-created onPress/onPin/onArchive/etc. closures
// on every render — a plain React.memo's default shallow-prop comparison
// would see those as "changed" every time regardless and re-render anyway.
// Those callbacks are behaviorally equivalent across renders (they all
// resolve to "call the handler for this link.id" through a stable ref in
// every caller), so this comparator deliberately ignores them and only
// compares what actually changes this row's rendered output: `link` itself
// — callers only ever give a link a new object identity when one of its
// fields actually changed (see index.tsx/search.tsx's setLinks/setFiltered
// updaters, which reuse the same reference for every unaffected row) — plus
// the two other props read directly for rendering.
function propsAreEqual(prev: Props, next: Props): boolean {
  return prev.link === next.link
    && prev.isPinned === next.isPinned
    && prev.selected === next.selected;
}

export default memo(LinkRow, propsAreEqual);
