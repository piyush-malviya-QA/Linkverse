import { Stack } from "expo-router";
import { useEffect } from "react";
import "../utils/polyfills";
import { setupDeepLinking } from "../utils/shareHandler";

export default function RootLayout() {
  useEffect(() => {
    const timer = setTimeout(() => {
      setupDeepLinking();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="links/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}
