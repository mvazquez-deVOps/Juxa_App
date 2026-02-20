import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, Linking, Image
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
  const [phone, setPhone] = useState(''); // Añadido para la migración
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false); // Añadido para la migración
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    checkExistingSession();
  }, []);

  const checkExistingSession = async () => {
    try {
      const token = await storage.getItem('juxa_token');
      if (token) {
        const userData = await storage.getItem('juxa_user_data');
        if (userData) {
          router.replace('/(tabs)');
          return;
        }
      }
    } catch {}
    setCheckingAuth(false);
  };

  const handleSubmit = async () => {
    if (loading) return;
    setError('');
    
    // Validaciones
    if (isRegister) {
      if (!name.trim()) { setError('Ingresa tu nombre'); return; }
      if (!phone.trim()) { setError('Ingresa tu teléfono'); return; }
      if (!acceptedTerms) { setError('Debes aceptar los términos y condiciones'); return; }
    }
    if (!email.trim() || !password) { setError('Ingresa email y contraseña'); return; }

    setLoading(true);
    try {
      let result;
      if (isRegister) {
        result = await api.auth.register(name.trim(), email.trim(), password, phone.trim());
      } else {
        result = await api.auth.login(email.trim(), password);
      }
      
      // Persistencia igual a la web (AuthView.tsx)
      await storage.setItem('juxa_token', result.token);
      
      const sessionUser = {
        id: result.userId,
        name: result.name,
        email: result.email,
        phone: result.phone,
        userType: result.personType
      };
      
      await storage.setItem('juxa_user_data', JSON.stringify(sessionUser));
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err.message || 'Error de conexión con los servicios de JUXA.');
    }
    setLoading(false);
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
          <View style={styles.logoContainer}>
            <Image 
              source={require('../assets/images/LOGO2.png')} 
              style={styles.logoImage} 
              resizeMode="contain"
            />
          </View>

          <Text style={styles.title}>{isRegister ? 'ÚNETE A JUXA' : 'BIENVENIDO A JUXA'}</Text>
          <Text style={styles.subtitle}>TU ASISTENTE LEGAL INTELIGENTE</Text>

          <View style={styles.form}>
            {isRegister && (
              <>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Nombre completo"
                    placeholderTextColor="#71717A"
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                  />
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Teléfono"
                    placeholderTextColor="#71717A"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                  />
                </View>
              </>
            )}

            <View style={styles.inputContainer}>
              <TextInput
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
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor="#71717A"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowPassword(!showPassword)}
              >
                <Feather name={showPassword ? 'eye-off' : 'eye'} size={20} color="#71717A" />
              </TouchableOpacity>
            </View>

            {isRegister && (
              <View style={styles.termsContainer}>
                <TouchableOpacity 
                  style={styles.checkbox} 
                  onPress={() => setAcceptedTerms(!acceptedTerms)}
                >
                  {acceptedTerms && <Feather name="check" size={14} color="#10B981" />}
                </TouchableOpacity>
                <Text style={styles.termsText}>
                  Acepto el{' '}
                  <Text style={styles.link} onPress={() => Linking.openURL('https://juxa.com/privacidad')}>
                    Aviso de privacidad
                  </Text>
                  {' y los '}
                  <Text style={styles.link} onPress={() => Linking.openURL('https://juxa.com/terminos')}>
                    Términos y Condiciones
                  </Text>
                </Text>
              </View>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {isRegister ? 'CREAR CUENTA' : 'ACCEDER'}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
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
  container: { flex: 1, backgroundColor: '#000000' },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#09090B', borderRadius: 24, padding: 40, borderWidth: 1, borderColor: '#27272A', alignItems: 'center' },
logoContainer: { 
    flexDirection: 'row', 
    marginBottom: 24,
    justifyContent: 'center',
    alignItems: 'center'
  },
  logoImage: {
    width: 200, // Ajusta este tamaño según como se vea mejor
    height: 70,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', textAlign: 'center', letterSpacing: 1, marginBottom: 8 },
  subtitle: { fontSize: 13, fontWeight: '600', color: '#10B981', textAlign: 'center', letterSpacing: 2, marginBottom: 32 },
  form: { width: '100%' },
  inputContainer: { backgroundColor: '#18181B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A', marginBottom: 14, flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, color: '#FFFFFF', fontSize: 16, paddingHorizontal: 18, paddingVertical: 16 },
  eyeButton: { padding: 14 },
  termsContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, paddingHorizontal: 4 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: '#27272A', backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  termsText: { flex: 1, color: '#71717A', fontSize: 12 },
  link: { color: '#10B981', fontWeight: 'bold', textDecorationLine: 'underline' },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  submitButton: { backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 14, shadowColor: '#2563EB', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', letterSpacing: 2 },
  divider: { height: 1, backgroundColor: '#27272A', marginVertical: 16 },
  switchText: { color: '#10B981', fontSize: 13, fontWeight: '700', textAlign: 'center', letterSpacing: 1 },
  footerText: { color: '#71717A', fontSize: 11, textAlign: 'center', marginTop: 24, letterSpacing: 1 },
});