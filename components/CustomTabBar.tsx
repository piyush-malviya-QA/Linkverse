import React from 'react';
import { View, TouchableWithoutFeedback, Animated, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { bottomNavigationStyles, materialBottomBarStyles } from '../constants/theme';

const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, descriptors, navigation }) => {
  const theme = useTheme();
  const navStyles = theme.dark ? bottomNavigationStyles.dark : bottomNavigationStyles.light;

  const iconNames = {
    index: { focused: 'home', unfocused: 'home-outline' },
    searchscreen: { focused: 'magnify', unfocused: 'magnify' },
    addlink: { focused: 'plus-circle', unfocused: 'plus-circle-outline' },
    profile: { focused: 'account', unfocused: 'account-outline' },
  };

  return (
    <View style={[styles.tabBar, { 
      backgroundColor: navStyles.backgroundColor,
      shadowColor: navStyles.shadowColor,
      ...materialBottomBarStyles 
    }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = options.tabBarLabel !== undefined
          ? options.tabBarLabel
          : options.title !== undefined
          ? options.title
          : route.name;

        const isFocused = state.index === index;
        const iconName = iconNames[route.name as keyof typeof iconNames];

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
          <TouchableWithoutFeedback
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
          >
            <View style={[
              styles.tabItem,
              isFocused && {
                backgroundColor: navStyles.activeIndicatorColor,
                transform: [{ scale: 1.05 }], // Slightly larger when active
              }
            ]}>
              <MaterialCommunityIcons
                name={(isFocused ? iconName?.focused : iconName?.unfocused) as any}
                size={24}
                color={isFocused ? navStyles.activeColor : navStyles.inactiveColor}
              />
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isFocused ? navStyles.activeColor : navStyles.inactiveColor,
                    fontFamily: theme.fonts.labelMedium.fontFamily,
                    fontWeight: isFocused ? '700' : '500', // Bolder when active
                  }
                ]}
                numberOfLines={1}
              >
                {typeof label === 'string' ? label : route.name}
              </Text>
            </View>
          </TouchableWithoutFeedback>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginHorizontal: 6,
    minHeight: 40,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
});

export default CustomTabBar;
