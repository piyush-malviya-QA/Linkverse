import { Stack } from "expo-router";
import { useEffect } from "react";
import { Auth0Provider } from 'react-native-auth0';
import { setupDeepLinking } from "../utils/shareHandler";
import { AuthProvider } from './auth/AuthContext';

export default function RootLayout() {
  useEffect(() => {
    setupDeepLinking();
  }, []);

  return (
    <Auth0Provider domain="dev-3cs250s0g7fep7hw.us.auth0.com" clientId="cuEMB9mHWoxHeGArBoTCuEH0zfNEtLZg">
      <AuthProvider>
        <Stack>
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="links/[id]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="auth/login"
            options={{ headerShown: false }}
          />
        </Stack>
      </AuthProvider>
    </Auth0Provider>
  );
}
