import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CHUNK_SIZE = 1500;
const CHUNK_PREFIX = '_chunk:';

export const secureStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      const chunkCount = await SecureStore.getItemAsync(`${CHUNK_PREFIX}${key}`);
      if (chunkCount) {
        const count = parseInt(chunkCount, 10);
        let value = '';
        for (let i = 0; i < count; i++) {
          const chunk = await SecureStore.getItemAsync(`${CHUNK_PREFIX}${key}:${i}`);
          if (chunk === null) return null;
          value += chunk;
        }
        return value;
      }
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) return value;
    } catch {
      // SecureStore unavailable — fall back below
    }
    return AsyncStorage.getItem(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (value.length > CHUNK_SIZE) {
        const chunks: string[] = [];
        for (let i = 0; i < value.length; i += CHUNK_SIZE) {
          chunks.push(value.slice(i, i + CHUNK_SIZE));
        }
        await SecureStore.setItemAsync(`${CHUNK_PREFIX}${key}`, chunks.length.toString());
        for (let i = 0; i < chunks.length; i++) {
          await SecureStore.setItemAsync(`${CHUNK_PREFIX}${key}:${i}`, chunks[i]);
        }
        await SecureStore.deleteItemAsync(key);
      } else {
        await SecureStore.setItemAsync(key, value);
        const oldCount = await SecureStore.getItemAsync(`${CHUNK_PREFIX}${key}`);
        if (oldCount) {
          const count = parseInt(oldCount, 10);
          for (let i = 0; i < count; i++) {
            await SecureStore.deleteItemAsync(`${CHUNK_PREFIX}${key}:${i}`);
          }
          await SecureStore.deleteItemAsync(`${CHUNK_PREFIX}${key}`);
        }
      }
      return;
    } catch {
      // SecureStore unavailable or value too large — fall back to AsyncStorage
    }
    await AsyncStorage.setItem(key, value);
  },

  async removeItem(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key);
      const chunkCount = await SecureStore.getItemAsync(`${CHUNK_PREFIX}${key}`);
      if (chunkCount) {
        const count = parseInt(chunkCount, 10);
        for (let i = 0; i < count; i++) {
          await SecureStore.deleteItemAsync(`${CHUNK_PREFIX}${key}:${i}`);
        }
        await SecureStore.deleteItemAsync(`${CHUNK_PREFIX}${key}`);
      }
    } catch {
      // SecureStore unavailable
    }
    await AsyncStorage.removeItem(key);
  },
};
