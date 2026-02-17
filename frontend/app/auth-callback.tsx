import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../src/utils/api';
import { storage } from '../src/utils/storage';

export default function AuthCallbackScreen() {
  const router = useRouter();
  const hasProcessed = useRef(false);

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;
    processAuthCallback();
  }, []);

  const processAuthCallback = async () => {
    try {
      let sessionId = '';
      if (Platform.OS === 'web') {
        const hash = window.location.hash;
        if (hash && hash.includes('session_id=')) {
          sessionId = hash.split('session_id=')[1]?.split('&')[0] || '';
        }
      }

      if (!sessionId) {
        router.replace('/');
        return;
      }

      const result = await api.auth.googleSession(sessionId);
      await storage.setItem('session_token', result.session_token);
      await storage.setItem('user_data', JSON.stringify(result.user));
      router.replace('/(tabs)/');
    } catch (err) {
      console.error('Auth callback error:', err);
      router.replace('/');
    }
  };

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#2563EB" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
