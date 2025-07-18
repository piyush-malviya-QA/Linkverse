import * as FileSystem from 'expo-file-system';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function IndexScreen() {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkFirstTime();
  }, []);

  const checkFirstTime = async () => {
    try {
      // Check if links.json exists - if it does, user has used the app before
      const fileUri = FileSystem.documentDirectory + 'links.json';
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      
      if (fileInfo.exists) {
        // User has used the app before, go to main tabs
        router.replace('/(tabs)');
      } else {
        // First time user, show welcome screen
        router.replace('/welcome');
      }
    } catch {
      // If there's an error, show welcome screen to be safe
      router.replace('/welcome');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#6D28D9' }}>
        <ActivityIndicator size="large" color="white" />
      </View>
    );
  }

  return null;
}
