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

let Notifications: typeof import('expo-notifications') | null = null;
try {
  Notifications = require('expo-notifications');
} catch {
  // expo-notifications unavailable in Expo Go on Android SDK 53+
}
import '../utils/polyfills';
import './quicksaveEntry';
import { useThemeSetup } from '../hooks/useTheme';
import { setupDeepLinking, setupShareIntents } from '../utils/shareHandler';
import { initDb, getLinksWithPendingResurface, setActiveDbUser } from '../utils/db';
import { warmUpFetchEngine } from '../utils/browserFetch';
import { isWebUrl } from '../utils/urlSafety';
import { supabase } from '../utils/supabase';
import { registerPushToken } from '../utils/pushTokens';
import { syncNow } from '../utils/sync/syncEngine';
import { registerBackgroundTask } from '../utils/backgroundLinkChecker';
import { scheduleCatchupForExistingLinks } from '../utils/notificationScheduler';
import * as Sentry from '@sentry/react-native';
import { scrubSentryEvent } from '../utils/sentryScrubber';
import { captureLoadScreen } from '../utils/sentry';
import { Button } from '../components/Button';
import { SyncProvider } from '../components/SyncProvider';
import { SubscriptionProvider } from '../components/SubscriptionProvider';
import SyncConsentGate from '../components/SyncConsentGate';
import AsyncStorage from '@react-native-async-storage/async-storage';

export let sentryOptOut = false;
export async function refreshSentryOptOut(): Promise<void> {
  sentryOptOut = (await AsyncStorage.getItem('sentry_opt_out')) === 'true';
}

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',

  sendDefaultPii: false,

  enableLogs: __DEV__,

  // Capture native-level fatal crashes (e.g. mqt_v_native FATAL EXCEPTION)
  // that bypass the JS error boundary.
  enableNative: true,

  beforeSend(event) {
    if (sentryOptOut) return null;
    return scrubSentryEvent(event);
  },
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
      captureLoadScreen(error, 'background-task');
      return false;
    }
  }
  return false;
}

export default Sentry.wrap(function RootLayout() {
  const [dbInitError, setDbInitError] = useState<string | null>(null);
  const { t } = useTranslation();

  useThemeSetup();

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
    refreshSentryOptOut().catch(() => {});
    warmUpFetchEngine();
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
    }).catch(err => {
      console.error('[RootLayout] DB init failed:', err);
      setDbInitError(err instanceof Error ? err.message : t('errors.dbInitFailed'));
    });
    requestNotificationPermission().catch(() => {});
    requestBackgroundTaskPermission().catch(() => {});

    // Restore Supabase session: scope the local DB to the signed-in user (or the
    // anonymous DB when signed out) and register the push token if signed in.
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setActiveDbUser(session?.user?.id ?? null).catch(console.error);
        if (session) registerPushToken().catch(console.error);
      })
      .catch(console.error);

    // React to auth changes: swap the active per-user database, and re-register
    // the push token on sign-in (covers sign-in from the auth/onboarding screens).
    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      setActiveDbUser(session?.user?.id ?? null).catch(console.error);
      if (event === 'SIGNED_IN' && session) registerPushToken().catch(console.error);
    });

    // Silent push-wake: a 'sync' data notification (sent when another device
    // changes data) triggers a delta pull. Only syncing (Pro) devices register
    // a push token, and syncNow() is a no-op on Free. Fires when the app is alive; the
    // background task + Realtime cover the other cases.
    const receivedSub = Notifications?.addNotificationReceivedListener(notification => {
      const data = notification.request.content.data as { type?: string };
      if (data?.type === 'sync') syncNow().catch(() => {});
    });

    AsyncStorage.getItem('lv:pending_share_sync').then(v => {
      if (v === '1') {
        AsyncStorage.removeItem('lv:pending_share_sync').catch(() => {});
        syncNow().catch(() => {});
      }
    }).catch(() => {});

    const responseSub = Notifications?.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as {
        type?: string;
        linkId?: string;
        sharedUrl?: string;
        count?: number;
      };

      const ALLOWED_TYPES = new Set([
        'success', 'duplicate', 'failure', 'resurface', 'reminder', 'deadLinks',
      ]);
      if (!data || typeof data.type !== 'string' || !ALLOWED_TYPES.has(data.type)) return;

      const LINK_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
      const safeLinkId = (id?: string): id is string =>
        typeof id === 'string' && LINK_ID_RE.test(id);

      if (data.type === 'success') {
        router.push('/(tabs)');
      } else if (data.type === 'duplicate') {
        if (safeLinkId(data.linkId)) router.push({ pathname: '/links/[id]', params: { id: data.linkId } });
      } else if (data.type === 'failure') {
        if (typeof data.sharedUrl === 'string' && isWebUrl(data.sharedUrl)) {
          router.push({ pathname: '/addlink', params: { sharedUrl: data.sharedUrl } });
        }
      } else if (data.type === 'resurface') {
        router.push('/resurface' as any);
      } else if (data.type === 'reminder') {
        if (safeLinkId(data.linkId)) router.push({ pathname: '/links/[id]', params: { id: data.linkId } });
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
      receivedSub?.remove();
      responseSub?.remove();
      authSub?.subscription.unsubscribe();
    };
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
    <SafeAreaProvider>
    <SubscriptionProvider>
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
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
            <Stack.Screen name="auth" options={{ headerShown: false, presentation: 'modal' }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="links/[id]" options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="quicksave" options={{ headerShown: false }} />
            <Stack.Screen name="deadlinks" options={{ headerShown: false }} />
            <Stack.Screen name="resurface" options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="addlink" options={{ headerShown: false }} />
            <Stack.Screen name="import" options={{ headerShown: false }} />
            <Stack.Screen name="pro" options={{ headerShown: false, presentation: 'modal' }} />
          </Stack>
        </GestureHandlerRootView>
        <SyncProvider />
        <SyncConsentGate />
      </View>
    </SubscriptionProvider>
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
