import { Stack } from "expo-router";
import { useEffect } from "react";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import "../app/globals.css";

export default function RootLayout() {
  useEffect(() => {
    const handleInitialURL = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        
        if (initialUrl) {
          const parsed = Linking.parse(initialUrl);
          
          // Check if this is a share intent by looking for shared content
          if (parsed.queryParams?.text || parsed.queryParams?.url) {
            const sharedContent = parsed.queryParams.text || parsed.queryParams.url;
            // Navigate to share screen with the shared content
            setTimeout(() => {
              router.push({
                pathname: '/share' as any,
                params: { text: sharedContent as string }
              });
            }, 100);
          }
        }
      } catch (error) {
        console.error('Error handling initial URL:', error);
      }
    };

    handleInitialURL();

    // Listen for URL changes when app is already running
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const parsed = Linking.parse(url);
      
      if (parsed.queryParams?.text || parsed.queryParams?.url) {
        const sharedContent = parsed.queryParams.text || parsed.queryParams.url;
        router.push({
          pathname: '/share' as any,
          params: { text: sharedContent as string }
        });
      }
    });

    return () => subscription?.remove();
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
