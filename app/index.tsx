import { Redirect, useRootNavigationState } from 'expo-router';

export default function IndexScreen() {
  const rootState = useRootNavigationState();

  if (!rootState?.key) {
    return null;
  }

  return <Redirect href="/(tabs)" />;
}
