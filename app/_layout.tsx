import { Stack } from "expo-router";
import { useEffect } from "react";
import "../app/globals.css";
import { enhancedShareHandler } from "../utils/enhancedShareHandler";

export default function RootLayout() {
  useEffect(() => {
    // Initialize enhanced share handler
    const initializeShareHandler = async () => {
      try {
        await enhancedShareHandler.initialize();
        console.log('Enhanced share handler initialized');
      } catch (error) {
        console.error('Failed to initialize enhanced share handler:', error);
      }
    };

    initializeShareHandler();
  }, []);

  return <Stack>
    <Stack.Screen
      name="(tabs)"
      options={{ headerShown: false }}
    />
    
    <Stack.Screen
      name="share"
      options={{ headerShown: false }}
    />
    
    <Stack.Screen
      name="links/[id]"
      options={{ headerShown: false }}
    />
  </Stack>;
}
