import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';
import { Provider as PaperProvider } from 'react-native-paper';
import { lightTheme, darkTheme, DARK } from '../../constants/theme';
import CustomTabBar from '../../components/CustomTabBar';
import i18n from '../../locales';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  return (
    <PaperProvider theme={theme}>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: DARK.canvas } }}
      >
        <Tabs.Screen name="index" options={{ title: i18n.t('tabs.library') }} />
        <Tabs.Screen name="collections" options={{ title: i18n.t('tabs.collections') }} />
        <Tabs.Screen name="search" options={{ title: i18n.t('tabs.search') }} />
        <Tabs.Screen name="profile" options={{ title: i18n.t('tabs.profile') }} />
      </Tabs>
    </PaperProvider>
  );
}
