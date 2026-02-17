import { Platform } from 'react-native';

let SecureStore: any = null;

// Dynamically import SecureStore for native platforms
if (Platform.OS !== 'web') {
  SecureStore = require('expo-secure-store');
}

const WEB_STORAGE_PREFIX = 'juxa_';

export const storage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        return localStorage.getItem(WEB_STORAGE_PREFIX + key);
      } catch {
        return null;
      }
    }
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(WEB_STORAGE_PREFIX + key, value);
      } catch {}
      return;
    }
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {}
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        localStorage.removeItem(WEB_STORAGE_PREFIX + key);
      } catch {}
      return;
    }
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {}
  },
};
