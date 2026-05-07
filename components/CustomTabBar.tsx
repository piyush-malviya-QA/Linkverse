import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { N } from '../constants/theme';

const ICON_MAP = {
  index: { focused: 'home' as const, unfocused: 'home-outline' as const },
  addlink: { focused: 'plus-circle' as const, unfocused: 'plus-circle-outline' as const },
  searchscreen: { focused: 'magnify' as const, unfocused: 'magnify' as const },
  profile: { focused: 'account' as const, unfocused: 'account-outline' as const },
};

const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, descriptors, navigation }) => {
  return (
    <View style={styles.tabBar}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const icons = ICON_MAP[route.name as keyof typeof ICON_MAP];

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tabItem}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
          >
            <View style={[styles.iconWrap, isFocused && styles.iconWrapActive]}>
              <MaterialCommunityIcons
                name={isFocused ? icons?.focused : icons?.unfocused}
                size={22}
                color={isFocused ? N.accent : N.inkMuted}
              />
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    backgroundColor: N.bg,
    borderTopWidth: 1,
    borderTopColor: N.rule,
    height: 54,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 40,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  iconWrapActive: {
    backgroundColor: N.accentSoft,
  },
});

export default CustomTabBar;
