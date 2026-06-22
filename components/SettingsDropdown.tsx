import React, { useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { Theme } from '../constants/theme';

export interface DropdownOption {
  value: string;
  label: string;
  emoji?: string;
}

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  title: string;
  description?: string;
  data: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
}

const OPTION_HEIGHT = 44;
const PANEL_PADDING = 6;
const SCREEN_W = Dimensions.get('window').width;
const SCREEN_H = Dimensions.get('window').height;

export default function SettingsDropdown({
  icon,
  iconBg,
  iconColor,
  title,
  description,
  data,
  value,
  onChange,
}: Props) {
  const T = useTheme();
  const [open, setOpen] = useState(false);
  const [panelPos, setPanelPos] = useState({ x: 16, y: 200, w: SCREEN_W - 32, above: false });
  const triggerRef = useRef<View>(null);
  const rotate = useRef(new Animated.Value(0)).current;

  const selected = data.find((d) => d.value === value);

  const openPanel = () => {
    if (open) {
      closePanel();
      return;
    }
    setOpen(true);
    Animated.timing(rotate, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
    triggerRef.current?.measureInWindow((x, y, w, h) => {
      if (!w) return;
      const panelH = data.length * OPTION_HEIGHT + PANEL_PADDING * 2 + 8;
      const belowY = y + h + 4;
      const above = belowY + panelH > SCREEN_H - 16 && y - panelH > 16;
      setPanelPos({ x, y: above ? y - panelH - 4 : belowY, w, above });
    });
  };

  const closePanel = () => {
    Animated.timing(rotate, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start();
    setOpen(false);
  };

  const handleSelect = (v: string) => {
    onChange(v);
    closePanel();
  };

  const rotateDeg = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const styles = makeStyles(T);

  return (
    <>
      <TouchableOpacity
        ref={triggerRef}
        activeOpacity={0.7}
        onPress={openPanel}
        style={styles.row}
      >
        {icon && (
          <View style={[styles.iconBox, { backgroundColor: iconBg ?? T.surface2 }]}>
            <Ionicons name={icon} size={17} color={iconColor ?? T.ink3} />
          </View>
        )}
        <View style={styles.textCol}>
          <Text style={styles.titleText}>{title}</Text>
          {description ? <Text style={styles.descText}>{description}</Text> : null}
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText} numberOfLines={1}>
            {selected?.emoji ? `${selected.emoji} ` : ''}
            {selected?.label}
          </Text>
          <Animated.View style={{ transform: [{ rotate: rotateDeg }] }}>
            <Ionicons name="chevron-down" size={14} color={T.violet} />
          </Animated.View>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="none" onRequestClose={closePanel}>
        <Pressable style={styles.overlay} onPress={closePanel}>
          <View
            style={[
              styles.panel,
              {
                position: 'absolute',
                left: panelPos.x,
                top: panelPos.y,
                width: panelPos.w,
              },
            ]}
          >
            {data.map((opt) => {
              const isSel = opt.value === value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  onPress={() => handleSelect(opt.value)}
                  activeOpacity={0.7}
                  style={[styles.option, isSel && styles.optionSelected]}
                >
                  <Text style={[styles.optionText, isSel && styles.optionTextSelected]} numberOfLines={1}>
                    {opt.emoji ? `${opt.emoji} ` : ''}
                    {opt.label}
                  </Text>
                  {isSel && <Ionicons name="checkmark" size={16} color={T.violet} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const makeStyles = (T: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      minHeight: 54,
    },
    iconBox: {
      width: 32,
      height: 32,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    textCol: {
      flex: 1,
      minWidth: 0,
    },
    titleText: {
      fontSize: 14,
      fontWeight: '500',
      color: T.ink,
    },
    descText: {
      fontSize: 12,
      color: T.ink3,
      marginTop: 1,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: T.hairline,
      backgroundColor: T.surface2,
      maxWidth: 150,
      flexShrink: 0,
    },
    pillText: {
      fontSize: 13,
      color: T.violet,
      fontWeight: '500',
      flexShrink: 1,
    },
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.25)',
    },
    panel: {
      backgroundColor: T.surface,
      borderRadius: 12,
      padding: PANEL_PADDING,
      borderWidth: 1,
      borderColor: T.hairlineStrong,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 8,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: OPTION_HEIGHT,
      paddingHorizontal: 12,
      borderRadius: 8,
      gap: 8,
    },
    optionSelected: {
      backgroundColor: T.surface2,
    },
    optionText: {
      flex: 1,
      fontSize: 14,
      color: T.ink,
    },
    optionTextSelected: {
      fontWeight: '600',
      color: T.violet,
    },
  });
