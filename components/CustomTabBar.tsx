import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

export const TAB_BAR_HEIGHT = 82;

const TABS = [
  { name: 'index', label: 'Library', icon: 'home-outline', activeIcon: 'home' },
  { name: 'collections', label: 'Collections', icon: 'folder-outline', activeIcon: 'folder' },
  { name: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
  { name: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

export default function CustomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <View style={styles.inner}>
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const isFocused = state.index === index;
          const tabDef = TABS.find(t => t.name === route.name) || TABS[0];

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              onLongPress={onLongPress}
              style={styles.tab}
              activeOpacity={0.7}
            >
              <View style={[styles.iconWrap, isFocused && styles.iconWrapActive]}>
                <Ionicons
                  name={(isFocused ? tabDef.activeIcon : tabDef.icon) as any}
                  size={22}
                  color={isFocused ? N.accent : N.faint}
                />
              </View>
              <Text style={[styles.label, isFocused && styles.labelActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: N.bg,
    borderTopWidth: 1,
    borderTopColor: N.line,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 8,
    height: TAB_BAR_HEIGHT - 8, // base height before safe area
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  iconWrap: {
    width: 56,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  iconWrapActive: {
    backgroundColor: N.accentSoft,
  },
  label: {
    fontSize: 10,
    color: N.faint,
    fontWeight: '500',
  },
  labelActive: {
    color: N.accent,
    fontWeight: '600',
  },
});
