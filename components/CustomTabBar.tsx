import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

export const TAB_BAR_HEIGHT = 82;

const TABS = [
  { name: 'index',       label: 'Library',     icon: 'book-outline',   activeIcon: 'book' },
  { name: 'collections', label: 'Collections', icon: 'grid-outline',   activeIcon: 'grid' },
  { name: 'search',      label: 'Search',      icon: 'search-outline', activeIcon: 'search' },
  { name: 'profile',     label: 'Profile',     icon: 'person-outline', activeIcon: 'person' },
];

export default function CustomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  const T = useTheme();

  const styles = useMemo(() => StyleSheet.create({
    bar: {
      flexDirection: 'row',
      borderRadius: 24,
      borderWidth: 1,
      borderColor: T.hairlineStrong,
      paddingVertical: 8,
      paddingHorizontal: 10,
      overflow: 'hidden',
      backgroundColor: 'rgba(28,23,41,0.92)',
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      gap: 3.5,
      paddingVertical: 5,
      borderRadius: 14,
    },
    label: {
      fontFamily: MONO,
      fontSize: 8.5,
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    dot: {
      width: 14,
      height: 2,
      borderRadius: 2,
      backgroundColor: T.violetBright,
      marginTop: 1,
    },
  }), [T]);

  return (
    <View style={{ paddingBottom: insets.bottom + 8, paddingHorizontal: 16, paddingTop: 10, backgroundColor: T.screen }}>
      <BlurView
        intensity={80}
        tint="dark"
        style={[styles.bar]}
      >
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;
          const tabDef = TABS.find(t => t.name === route.name) ?? TABS[0];
          const { options } = descriptors[route.key];

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              style={styles.tab}
              activeOpacity={0.7}
            >
              <Ionicons
                name={(isFocused ? tabDef.activeIcon : tabDef.icon) as any}
                size={22}
                color={isFocused ? T.violetBright : T.ink3}
              />
              <Text style={[styles.label, { color: isFocused ? T.violetBright : T.ink3 }]}>
                {tabDef.label}
              </Text>
              {isFocused && <View style={styles.dot} />}
            </TouchableOpacity>
          );
        })}
      </BlurView>
    </View>
  );
}
