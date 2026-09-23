import { useEffect, useState } from 'react';
import { AppRegistry, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import ShareModule from '../modules/share-module';
import { QuickSaveCore } from './quicksave';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { extractUrl } from '../utils/urlExtractor';
import { warmUpFetchEngine } from '../utils/browserFetch';
import { log, captureQuickSave } from '../utils/sentry';

// ShareDialogActivity uses Theme.App.SplashScreen so there's no white flash
// during JS load. The splash overlay stays until JS asks it to hide; in the
// share flow nothing else triggers that, so do it here as soon as the entry
// component mounts.
SplashScreen.hideAsync().catch(() => {});

function QuicksaveEntry() {
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    // The share activity is a separate process/entry point from the main
    // app, so it pays the Cronet engine's construction cost fresh unless it
    // also warms it up — and this activity's whole job is to fetch a
    // preview within a tight window, making that cost more visible here
    // than anywhere else (plan §6.3). Safe to call even if the main app
    // already warmed it up in this process.
    warmUpFetchEngine();

    const dismiss = () => {
      log('[quicksaveEntry] dismissing');
      if (!cancelled) ShareModule.finishShare();
    };

    const timeoutTimer = setTimeout(() => {
      log('[quicksaveEntry] timeout');
      dismiss();
    }, 8000);

    log('[quicksaveEntry] calling getSharedUrl()');
    ShareModule.getSharedUrl()
      .then((raw) => {
        if (cancelled) return;
        clearTimeout(timeoutTimer);
        const url = raw ? extractUrl(raw) : null;
        log('[quicksaveEntry] getSharedUrl resolved:', raw, '→ extracted:', url);
        if (url) {
          setSharedUrl(url);
        } else {
          dismiss();
        }
      })
      .catch((e: any) => {
        captureQuickSave(e);
        dismiss();
      });

    return () => {
      cancelled = true;
      clearTimeout(timeoutTimer);
    };
  }, []);

  if (!sharedUrl) return <View style={styles.root} />;
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <QuickSaveCore sharedUrl={sharedUrl} standalone />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
});

AppRegistry.registerComponent('quicksaveEntry', () => QuicksaveEntry);

// Not a router screen — registered via AppRegistry for the Android share activity.
// Default export silences Expo Router's missing-export warning.
export default function QuicksaveEntryRoute() { return null; }
