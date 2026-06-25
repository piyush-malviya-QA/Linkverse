import { useEffect, useState } from 'react';
import { Redirect, useRootNavigationState } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function IndexScreen() {
  const rootState = useRootNavigationState();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('onboarding_complete')
      .then((flag) => setOnboarded(flag === 'true'))
      .catch(() => setOnboarded(true)); // fail open — never trap the user in onboarding
  }, []);

  // Wait for both navigation state and the AsyncStorage flag before redirecting.
  if (!rootState?.key || onboarded === null) {
    return null;
  }

  return <Redirect href={(onboarded ? '/(tabs)' : '/onboarding') as any} />;
}
