import { Stack } from "expo-router";
import { useEffect } from "react";
import { setupDeepLinking } from "../utils/shareHandler";

export default function RootLayout() {
  useEffect(() => {
    // Much faster setup - app layout is ready much sooner
    const timer = setTimeout(() => {
      setupDeepLinking();
    }, 100); // Reduced from 500ms to 100ms

    return () => clearTimeout(timer);
  }, []);

  return (
    <Stack>
      <Stack.Screen
        name="index"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="welcome"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="(tabs)"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="links/[id]"
        options={{ headerShown: false }}
      />
    </Stack>
  );
}
