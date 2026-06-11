import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Platform, View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import i18n, { initLanguage } from '@/locales';
import * as BackgroundTask from 'expo-background-task';
import * as Font from 'expo-font';
import * as TaskManager from 'expo-task-manager';

let Notifications: typeof import('expo-notifications') | null = null;
try {
  Notifications = require('expo-notifications');
} catch {
  // expo-notifications unavailable in Expo Go on Android SDK 53+
}
import '../utils/polyfills';
import './quicksaveEntry';
import { setupDeepLinking, setupShareIntents } from '../utils/shareHandler';
import { initDb, getLinksWithPendingResurface } from '../utils/db';
import { registerBackgroundTask } from '../utils/backgroundLinkChecker';
import { scheduleCatchupForExistingLinks } from '../utils/notificationScheduler';
import * as Sentry from '@sentry/react-native';
import { Button } from '../components/Button';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BG_SYNC_TASK_NAME } from '../utils/yjs/bgSyncHandler';
import { rehydrateYDoc, seedFromSqliteIfFirstRun } from '../utils/yjs/persistence';
import { initSyncMirror } from '../utils/yjs/syncMirror';
import { initSyncProvider } from '../utils/yjs/wsSyncProvider';
import { deriveKeys } from '../utils/yjs/crypto';
import { ydoc, markYdocInitialized, isYdocInitialized } from '../utils/yjs/ydoc';

Sentry.init({
  dsn: 'https://77dbcef0fa22d591c2af367ffc8a2492@o4510679574970368.ingest.us.sentry.io/4511369343270912',

  // Adds more context data to events (IP address, cookies, user, etc.)
  // For more information, visit: https://docs.sentry.io/platforms/react-native/data-management/data-collected/
  sendDefaultPii: true,

  // Enable Logs
  enableLogs: true,

  // uncomment the line below to enable Spotlight (https://spotlightjs.com)
  // spotlight: __DEV__,
});

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function requestNotificationPermission(): Promise<void> {
  if (!Notifications) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: i18n.t('notifications.channelName'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.requestPermissionsAsync();
}

async function requestBackgroundTaskPermission(): Promise<boolean> {
  const status = await BackgroundTask.getStatusAsync();
  if (status === BackgroundTask.BackgroundTaskStatus.Available) {
    try {
      await registerBackgroundTask();
      return true;
    } catch (error) {
      console.error('Failed to register background task:', error);
      return false;
    }
  }
  return false;
}

export default Sentry.wrap(function RootLayout() {
  const [dbInitError, setDbInitError] = useState<string | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    Font.loadAsync({
      'Satoshi-Variable': require('../assets/fonts/Satoshi-Variable.ttf'),
      'Satoshi-VariableItalic': require('../assets/fonts/Satoshi-VariableItalic.ttf'),
      'Satoshi-Regular': require('../assets/fonts/Satoshi-Regular.otf'),
      'Satoshi-Bold': require('../assets/fonts/Satoshi-Bold.otf'),
    }).catch(err => console.warn('Font loading error:', err));
  }, []);

  useEffect(() => {
    initLanguage().catch(() => {});
    initDb().then(async (justRanV8) => {
      if (justRanV8) {
        try {
          const now = new Date().toISOString();
          const pendingLinks = await getLinksWithPendingResurface(now);
          if (pendingLinks.length > 0) {
            await scheduleCatchupForExistingLinks(pendingLinks);
          }
        } catch (e) {
          console.warn('Catch-up scheduling failed:', e);
        }
      }

      // Yjs sync initialization
      if (!isYdocInitialized()) {
        const secret = await AsyncStorage.getItem('linkverse_library_secret')
        const wsUrl = await AsyncStorage.getItem('linkverse_ws_url')
        await rehydrateYDoc(ydoc)
        await seedFromSqliteIfFirstRun()
        initSyncMirror(ydoc)
        markYdocInitialized()

        if (secret && wsUrl) {
          const { encKey, roomId } = await deriveKeys(secret)
          const provider = initSyncProvider({ wsUrl, roomId, encKey })
          provider.connect()

          if (Notifications) {
            const nativeToken = await Notifications.getDevicePushTokenAsync().catch(() => null)
            if (nativeToken) {
              const platform = Platform.OS === 'ios' ? 'ios' : 'android'
              fetch(`${wsUrl}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ roomId, pushToken: nativeToken.data, platform }),
              }).catch(console.error)
            }
          }
        }
      }

      // Background sync task registration
      await TaskManager.isAvailableAsync().then(async (available) => {
        if (!available) return
        const registered = await TaskManager.isTaskRegisteredAsync(BG_SYNC_TASK_NAME)
        if (!registered) {
          await Notifications?.registerTaskAsync?.(BG_SYNC_TASK_NAME).catch(console.error)
        }
      }).catch(console.error)
    }).catch(err => {
      console.error('[RootLayout] DB init failed:', err);
      setDbInitError(err instanceof Error ? err.message : t('errors.dbInitFailed'));
    });
    requestNotificationPermission().catch(() => {});
    requestBackgroundTaskPermission().catch(() => {});

    const responseSub = Notifications?.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as {
        type: 'success' | 'duplicate' | 'failure' | 'resurface' | 'reminder' | 'deadLinks';
        linkId?: string;
        sharedUrl?: string;
        count?: number;
      };

      if (data.type === 'success') {
        router.push('/(tabs)');
      } else if (data.type === 'duplicate' && data.linkId) {
        router.push(`/links/${data.linkId}`);
      } else if (data.type === 'failure' && data.sharedUrl) {
        router.push({
          pathname: '/addlink',
          params: { sharedUrl: data.sharedUrl },
        });
      } else if (data.type === 'resurface') {
        router.push('/resurface' as any);
      } else if (data.type === 'reminder' && data.linkId) {
        router.push(`/links/${data.linkId}`);
      } else if (data.type === 'deadLinks') {
        router.push('/deadlinks');
      }
    });

    setupShareIntents();

    const timer = setTimeout(() => {
      setupDeepLinking();
    }, 100);

    return () => {
      clearTimeout(timer);
      responseSub?.remove();
    };
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
    <SafeAreaProvider>
      <View style={styles.appContainer}>
        {dbInitError && (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>{t('errors.dbError')}</Text>
            <Text style={styles.errorMessage}>{dbInitError}</Text>
            <Button
              label={t('common.retry')}
              variant="primary"
              onPress={() => {
                setDbInitError(null);
                initDb().catch(err => {
                  console.error('[RootLayout] DB retry failed:', err);
                  setDbInitError(err instanceof Error ? err.message : t('errors.dbInitFailed'));
                });
              }}
            />
          </View>
        )}
        <GestureHandlerRootView style={styles.root}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="links/[id]" options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="quicksave" options={{ headerShown: false }} />
            <Stack.Screen name="deadlinks" options={{ headerShown: false }} />
            <Stack.Screen name="resurface" options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="addlink" options={{ headerShown: false }} />
            <Stack.Screen name="settings" options={{ headerShown: false }} />
            <Stack.Screen name="pairing" options={{ headerShown: false }} />
          </Stack>
        </GestureHandlerRootView>
      </View>
    </SafeAreaProvider>
    </I18nextProvider>
  );
  /*
  slide_from_right	Current 
  fade	Crossfade
  slide_from_bottom	
  slide_from_top	
  fade_from_bottom	
  none
  */
});

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    fontFamily: 'Satoshi-Variable',
  },
  root: { flex: 1 },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 9999,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#dc2626',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    color: '#767468',
    textAlign: 'center',
    marginBottom: 24,
  },
});
