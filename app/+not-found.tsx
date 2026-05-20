import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

export default function NotFound() {
  useEffect(() => {
    router.replace('/(tabs)');
  }, []);

  return <View style={{ flex: 1 }} />;
}
