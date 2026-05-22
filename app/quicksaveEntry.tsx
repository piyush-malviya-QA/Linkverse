import { useEffect, useState } from 'react';
import { AppRegistry, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import ShareModule from '../modules/share-module';
import { QuickSaveCore } from './quicksave';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// ShareDialogActivity uses Theme.App.SplashScreen so there's no white flash
// during JS load. The splash overlay stays until JS asks it to hide; in the
// share flow nothing else triggers that, so do it here as soon as the entry
// component mounts.
SplashScreen.hideAsync().catch(() => {});

// Extract the first http(s) URL from share-intent text. Some apps include
// decorations like "Source: Foo https://..." in EXTRA_TEXT; without this,
// quicksave's URL validation rejects the whole string.
function extractUrl(raw: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(/https?:\/\/[^\s]+/);
  if (!match) return null;
  return match[0].replace(/[.,)>\]'"!?]+$/, '');
}

function QuicksaveEntry() {
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const dismiss = () => {
      console.log('[quicksaveEntry] dismissing');
      if (!cancelled) ShareModule.finishShare();
    };

    const timeoutTimer = setTimeout(() => {
      console.log('[quicksaveEntry] timeout');
      dismiss();
    }, 8000);

    console.log('[quicksaveEntry] calling getSharedUrl()');
    ShareModule.getSharedUrl()
      .then((raw) => {
        if (cancelled) return;
        clearTimeout(timeoutTimer);
        const url = extractUrl(raw);
        console.log('[quicksaveEntry] getSharedUrl resolved:', raw, '→ extracted:', url);
        if (url) {
          setSharedUrl(url);
        } else {
          dismiss();
        }
      })
      .catch((e: any) => {
        console.warn('[quicksaveEntry] getSharedUrl error:', e?.message);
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
