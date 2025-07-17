import { Stack } from "expo-router";
import { useEffect } from "react";
import { setupDeepLinking } from "../utils/shareHandler";

export default function RootLayout() {
  useEffect(() => {
    setupDeepLinking();
  }, []);

  return (
    <Stack>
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
