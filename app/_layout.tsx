import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { AuthProvider, useAuth } from "../contexts/AuthContext";
import "../utils/polyfills";
import { setupDeepLinking } from "../utils/shareHandler";

// Auth protection component
function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [isNavigationReady, setIsNavigationReady] = useState(false);

  useEffect(() => {
    if (!isNavigationReady) {
      setIsNavigationReady(true);
      return;
    }

    const inAuthGroup = segments[0] === 'auth' as string;

    if (loading) {
      // Still loading, don't do anything yet
      return;
    }

    if (!user && !inAuthGroup) {
      // If not logged in and not in auth group, redirect to login
      router.replace('/auth/login' as any);
    } else if (user && inAuthGroup) {
      // If logged in and in auth group, redirect to home
      router.replace('/' as any);
    }
  }, [user, segments, loading, isNavigationReady]);

  useEffect(() => {
    // Setup deep linking
    const timer = setTimeout(() => {
      setupDeepLinking();
    }, 100);

    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  return <>{children}</>;
}

// Root layout with auth provider
export default function RootLayout() {
  return (
    <AuthProvider>
      <AuthGuard>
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
          <Stack.Screen
            name="auth"
            options={{ headerShown: false }}
          />
        </Stack>
      </AuthGuard>
    </AuthProvider>
  );
}
