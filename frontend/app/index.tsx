import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { api } from '../src/utils/api';
import { storage } from '../src/utils/storage';

export default function LoginScreen() {
  const router = useRouter();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    checkExistingSession();
  }, []);

  const checkExistingSession = async () => {
    try {
      const token = await storage.getItem('session_token');
      if (token) {
        const user = await api.auth.me(token);
        if (user) {
          router.replace('/(tabs)/');
          return;
        }
      }
    } catch {}
    setCheckingAuth(false);
  };

  const handleSubmit = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      let result;
      if (isRegister) {
        if (!name.trim()) { setError('Ingresa tu nombre'); setLoading(false); return; }
        result = await api.auth.register(name.trim(), email.trim(), password);
      } else {
        result = await api.auth.login(email.trim(), password);
      }
      await storage.setItem('session_token', result.session_token);
      await storage.setItem('user_data', JSON.stringify(result.user));
      router.replace('/(tabs)/');
    } catch (err: any) {
      setError(err.message || 'Error de autenticación');
    }
    setLoading(false);
  };

  const handleGoogleAuth = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    if (Platform.OS === 'web') {
      const redirectUrl = window.location.origin + '/auth-callback';
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    }
  };

  if (checkingAuth) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          {/* JUXA Logo */}
          <View style={styles.logoContainer}>
            <Text style={styles.logoJ}>J</Text>
            <Text style={styles.logoU}>U</Text>
            <Text style={styles.logoX}>X</Text>
            <Text style={styles.logoA}>A</Text>
          </View>

          <Text style={styles.title}>BIENVENIDO A JUXA</Text>
          <Text style={styles.subtitle}>TU ASISTENTE LEGAL INTELIGENTE</Text>

          {/* Form */}
          <View style={styles.form}>
            {isRegister && (
              <View style={styles.inputContainer}>
                <TextInput
                  testID="register-name-input"
                  style={styles.input}
                  placeholder="Nombre completo"
                  placeholderTextColor="#71717A"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.inputContainer}>
              <TextInput
                testID="login-email-input"
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="#71717A"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputContainer}>
              <TextInput
                testID="login-password-input"
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor="#71717A"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                testID="toggle-password-btn"
                style={styles.eyeButton}
                onPress={() => setShowPassword(!showPassword)}
              >
                <Feather name={showPassword ? 'eye' : 'eye-off'} size={20} color="#71717A" />
              </TouchableOpacity>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              testID="login-submit-btn"
              style={styles.submitButton}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {isRegister ? 'REGISTRARSE' : 'ACCEDER'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Google Auth */}
            {Platform.OS === 'web' && (
              <TouchableOpacity
                testID="google-auth-btn"
                style={styles.googleButton}
                onPress={handleGoogleAuth}
                activeOpacity={0.8}
              >
                <Feather name="mail" size={18} color="#FFFFFF" />
                <Text style={styles.googleText}>Continuar con Google</Text>
              </TouchableOpacity>
            )}

            <View style={styles.divider} />

            <TouchableOpacity
              testID="toggle-auth-mode-btn"
              onPress={() => { setIsRegister(!isRegister); setError(''); }}
            >
              <Text style={styles.switchText}>
                {isRegister ? 'YA TENGO CUENTA' : 'CREAR UNA CUENTA NUEVA'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerText}>
            ENCRIPTACIÓN DE GRADO LEGAL | JUXA 2026
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#09090B',
    borderRadius: 24,
    padding: 40,
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
  },
  logoContainer: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  logoJ: {
    fontSize: 48,
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#FFFFFF',
  },
  logoU: {
    fontSize: 48,
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#10B981',
  },
  logoX: {
    fontSize: 48,
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#2563EB',
  },
  logoA: {
    fontSize: 48,
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#FFFFFF',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: 1,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#10B981',
    textAlign: 'center',
    letterSpacing: 2,
    marginBottom: 32,
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  eyeButton: {
    padding: 14,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },
  submitButton: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2,
  },
  googleButton: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#27272A',
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
  },
  googleText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: '#27272A',
    marginVertical: 16,
  },
  switchText: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 1,
  },
  footerText: {
    color: '#71717A',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 24,
    letterSpacing: 1,
  },
});
