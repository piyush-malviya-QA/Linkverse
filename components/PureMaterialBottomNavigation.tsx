import React, { useState } from 'react';
import { View, StyleSheet, useColorScheme } from 'react-native';
import { BottomNavigation, Provider as PaperProvider } from 'react-native-paper';
import { StatusBar } from 'expo-status-bar';

// Import the actual screen components
const HomeRoute = () => {
  const HomeScreen = require('../(tabs)/index').default;
  return <HomeScreen />;
};

const SearchRoute = () => {
  const SearchScreen = require('../(tabs)/searchscreen').default;
  return <SearchScreen />;
};

const AddLinkRoute = () => {
  const AddLinkScreen = require('../(tabs)/addlink').default;
  return <AddLinkScreen />;
};

const ProfileRoute = () => {
  const ProfileScreen = require('../(tabs)/profile').default;
  return <ProfileScreen />;
};

import { lightTheme, darkTheme } from '../constants/theme';
import i18n from '../locales';

const PureMaterialBottomNavigation = () => {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  const [index, setIndex] = useState(0);
  const [routes] = useState([
    {
      key: 'home',
      title: i18n.t('tabs.library'),
      focusedIcon: 'home',
      unfocusedIcon: 'home-outline',
    },
    {
      key: 'search',
      title: i18n.t('tabs.search'),
      focusedIcon: 'magnify',
      unfocusedIcon: 'magnify',
    },
    {
      key: 'addlink',
      title: i18n.t('addLink.title'),
      focusedIcon: 'plus-circle',
      unfocusedIcon: 'plus-circle-outline',
    },
    {
      key: 'profile',
      title: i18n.t('tabs.profile'),
      focusedIcon: 'account',
      unfocusedIcon: 'account-outline',
    },
  ]);

  const renderScene = BottomNavigation.SceneMap({
    home: HomeRoute,
    search: SearchRoute,
    addlink: AddLinkRoute,
    profile: ProfileRoute,
  });

  return (
    <PaperProvider theme={theme}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.container}>
        <BottomNavigation
          navigationState={{ index, routes }}
          onIndexChange={setIndex}
          renderScene={renderScene}
          theme={theme}
          barStyle={[
            styles.bottomBar,
            { 
              backgroundColor: theme.colors.surface,
              shadowColor: theme.colors.shadow,
            }
          ]}
          activeColor={theme.colors.primary}
          inactiveColor={theme.colors.onSurfaceVariant}
          activeIndicatorStyle={{
            backgroundColor: theme.colors.primaryContainer,
            borderRadius: 16,
            height: 32,
            width: 64,
          }}
          compact={false}
          shifting={false}
          safeAreaInsets={{ bottom: 0 }}
          labelMaxFontSizeMultiplier={1.1}
        />
      </View>
    </PaperProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  bottomBar: {
    elevation: 8,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: 80,
    paddingVertical: 8,
  },
});

export default PureMaterialBottomNavigation;
