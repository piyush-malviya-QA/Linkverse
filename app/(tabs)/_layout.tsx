import { Tabs, router } from 'expo-router';
import { useColorScheme, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Provider as PaperProvider } from 'react-native-paper';
import { lightTheme, darkTheme } from '../../constants/theme';
import { N } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

const DRAWER_WIDTH = 280;

type DrawerItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  route: string;
};

const DRAWER_ITEMS: DrawerItem[] = [
  { icon: 'home-outline', label: 'Home', route: '/(tabs)' },
  { icon: 'sparkles-outline', label: 'Resurface', route: '/resurface' },
  { icon: 'skull-outline', label: 'Dead Links', route: '/deadlinks' },
  null as any,
  { icon: 'settings-outline', label: 'Settings', route: '/settings' },
];

let openDrawerFn: (() => void) | null = null;

export function openDrawer() {
  openDrawerFn?.();
}

export default function Layout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;

  const open = useCallback(() => {
    setDrawerOpen(true);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(overlayAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, overlayAnim]);

  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -DRAWER_WIDTH,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(overlayAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => setDrawerOpen(false));
  }, [slideAnim, overlayAnim]);

  useEffect(() => {
    openDrawerFn = open;
    return () => { openDrawerFn = null; };
  }, [open]);

  return (
    <PaperProvider theme={theme}>
      <View style={styles.root}>
        <Tabs
          tabBar={() => null}
          screenOptions={{ headerShown: false }}
        >
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
        </Tabs>

        {drawerOpen && (
          <TouchableOpacity
            style={styles.overlay}
            activeOpacity={1}
            onPress={close}
          >
            <Animated.View style={[styles.overlayFill, { opacity: overlayAnim }]} />
          </TouchableOpacity>
        )}

        <Animated.View
          style={[
            styles.drawer,
            { paddingTop: insets.top, transform: [{ translateX: slideAnim }] },
          ]}
        >
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerTitle}>LinkVerse</Text>
          </View>

          {DRAWER_ITEMS.map((item, idx) => {
            if (!item) {
              return <View key="sep" style={styles.drawerSeparator} />;
            }
            return (
              <TouchableOpacity
                key={item.route}
                style={styles.drawerItem}
                onPress={() => {
                  close();
                  setTimeout(() => {
                    if (item.route === '/(tabs)') {
                      router.replace('/(tabs)');
                    } else {
                      router.push(item.route as any);
                    }
                  }, 200);
                }}
                activeOpacity={0.7}
              >
                <Ionicons name={item.icon} size={20} color={N.inkMuted} />
                <Text style={styles.drawerItemLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      </View>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    elevation: 6,
  },
  overlayFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: N.surface,
    zIndex: 11,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  drawerHeader: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  drawerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: N.ink,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  drawerItemLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: N.ink,
  },
  drawerSeparator: {
    height: 1,
    backgroundColor: N.rule,
    marginVertical: 8,
    marginHorizontal: 20,
  },
});
