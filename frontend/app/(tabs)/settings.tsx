import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, TextInput, Image, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../../src/utils/api';
import { storage } from '../../src/utils/storage';

export default function SettingsTab() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [user, setUser] = useState<any>(null);
  const [tokenData, setTokenData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<'profile' | 'cedula' | 'plans' | 'security'>('profile');
  const [cedulaImage, setCedulaImage] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<any>(null);

  useEffect(() => { init(); }, []);

  const init = async () => {
    const t = await storage.getItem('session_token');
    if (!t) { router.replace('/'); return; }
    setToken(t);
    try {
      const [u, td] = await Promise.all([api.auth.me(t), api.tokens.balance(t)]);
      setUser(u); setTokenData(td);
    } catch {}
    setLoading(false);
  };

  const handleLogout = async () => {
    try { await api.auth.logout(token); } catch {}
    await storage.removeItem('session_token');
    await storage.removeItem('user_data');
    router.replace('/');
  };

  const handleProfileChange = async (profile: string) => {
    try {
      const u = await api.auth.updateProfile(token, { legal_profile: profile });
      setUser(u);
    } catch {}
  };

  const pickCedulaImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      setCedulaImage(result.assets[0].uri);
      if (result.assets[0].base64) {
        processOCR(result.assets[0].base64);
      }
    }
  };

  const processOCR = async (base64: string) => {
    setOcrLoading(true);
    try {
      const result = await api.ocr.scanCedula(token, base64);
      setOcrResult(result);
      if (result.validated) {
        await api.auth.updateProfile(token, { 
          cedula_validated: true,
          cedula_number: result.cedula_number,
          cedula_name: result.full_name
        });
        const u = await api.auth.me(token);
        setUser(u);
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo procesar la cédula');
    }
    setOcrLoading(false);
  };

  const handleSubscribe = async (planId: string) => {
    if (Platform.OS !== 'web') return;
    try {
      const originUrl = window.location.origin;
      const result = await api.subscriptions.checkout(token, planId, originUrl);
      if (result.url) window.location.href = result.url;
    } catch {}
  };

  const PROFILES = ['Postulante', 'Abogado', 'Juez', 'Estudiante', 'Notario', 'Fiscal'];
  const PLANS = [
    { id: 'free', name: 'Gratis', price: 0, tokens: 500, features: ['Chat básico', '1 consulta/día', 'Gems limitados'] },
    { id: 'pro', name: 'Pro', price: 499, tokens: 5000, features: ['Chat ilimitado', 'Escritura inteligente', 'OCR Documentos', '10 Gems'] },
    { id: 'plus', name: 'Plus', price: 1299, tokens: 20000, features: ['Todo Pro', 'Gems ilimitados', 'Academy completa', 'API access'] },
    { id: 'corporate', name: 'Corporativo', price: null, tokens: 100000, features: ['Todo Plus', 'Multi-usuario', 'SLA dedicado', 'Soporte prioritario'] },
  ];

  if (loading) return <View style={s.loadC}><ActivityIndicator size="large" color="#2563EB" /></View>;

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      {/* Header with Logout */}
      <View style={s.header}>
        <Text style={s.headerTitle}>CONFIGURACIÓN</Text>
        <TouchableOpacity testID="logout-btn" style={s.logoutBtn} onPress={handleLogout}>
          <Feather name="log-out" size={18} color="#EF4444" />
        </TouchableOpacity>
      </View>

      {/* Section Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsBar}>
        {[{id:'profile',l:'Perfil',i:'user'},{id:'cedula',l:'Cédula',i:'award'},{id:'plans',l:'Planes',i:'credit-card'},{id:'security',l:'Seguridad',i:'shield'}].map(t => (
          <TouchableOpacity key={t.id} style={[s.tab, activeSection === t.id && s.tabActive]} onPress={() => setActiveSection(t.id as any)}>
            <Feather name={t.i as any} size={16} color={activeSection === t.id ? '#FFF' : '#71717A'} />
            <Text style={[s.tabTxt, activeSection === t.id && s.tabTxtActive]}>{t.l}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
        {activeSection === 'profile' && (
          <>
            {/* Profile Header */}
            <View style={s.profileHeader}>
              <View style={s.avatarLarge}>
                <Text style={s.avatarLargeTxt}>{user?.name?.charAt(0)?.toUpperCase() || 'U'}</Text>
              </View>
              <Text style={s.userName}>{user?.name}</Text>
              <Text style={s.userEmail}>{user?.email}</Text>
              <View style={s.subBadge}>
                <Text style={s.subTxt}>{(user?.subscription || 'free').toUpperCase()}</Text>
              </View>
              {user?.cedula_validated && (
                <View style={s.verifiedBadge}>
                  <Feather name="check-circle" size={14} color="#10B981" />
                  <Text style={s.verifiedTxt}>CÉDULA VERIFICADA</Text>
                </View>
              )}
            </View>

            {/* Token Balance */}
            <View style={s.tokenCard}>
              <View style={s.tokenHeader}>
                <MaterialCommunityIcons name="lightning-bolt" size={20} color="#F59E0B" />
                <Text style={s.tokenTitle}>TOKENS JUXA</Text>
              </View>
              <Text style={s.tokenBalance}>{tokenData?.balance?.toLocaleString() || 0}</Text>
              <View style={s.tokenBar}>
                <View style={[s.tokenFill, { width: `${Math.min(((tokenData?.balance || 0) / (tokenData?.monthly_limit || 500)) * 100, 100)}%` }]} />
              </View>
              <Text style={s.tokenSub}>{tokenData?.balance || 0} / {tokenData?.monthly_limit?.toLocaleString() || 500} mensuales</Text>
            </View>

            {/* Legal Profile */}
            <View style={s.section}>
              <Text style={s.sectionTitle}>PERFIL LEGAL</Text>
              <View style={s.profileGrid}>
                {PROFILES.map(p => (
                  <TouchableOpacity key={p} style={[s.profileOption, user?.legal_profile === p && s.profileActive]} onPress={() => handleProfileChange(p)}>
                    <Text style={[s.profileOptTxt, user?.legal_profile === p && s.profileOptTxtActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        {activeSection === 'cedula' && (
          <>
            <View style={s.cedulaSection}>
              <Text style={s.sectionTitle}>VALIDACIÓN DE CÉDULA PROFESIONAL</Text>
              <Text style={s.cedulaSub}>Sube tu cédula para verificar tu identidad profesional</Text>
              
              <TouchableOpacity style={s.uploadBox} onPress={pickCedulaImage}>
                {cedulaImage ? (
                  <Image source={{ uri: cedulaImage }} style={s.cedulaPreview} resizeMode="cover" />
                ) : (
                  <>
                    <Feather name="upload" size={40} color="#2563EB" />
                    <Text style={s.uploadTxt}>SUBIR CÉDULA</Text>
                    <Text style={s.uploadSub}>Imagen JPG o PNG</Text>
                  </>
                )}
              </TouchableOpacity>

              {ocrLoading && (
                <View style={s.ocrLoading}>
                  <ActivityIndicator color="#2563EB" />
                  <Text style={s.ocrLoadingTxt}>Procesando con OCR...</Text>
                </View>
              )}

              {ocrResult && (
                <View style={[s.ocrResult, ocrResult.validated ? s.ocrSuccess : s.ocrError]}>
                  <Feather name={ocrResult.validated ? 'check-circle' : 'alert-circle'} size={24} color={ocrResult.validated ? '#10B981' : '#EF4444'} />
                  <View style={{flex:1,marginLeft:12}}>
                    <Text style={s.ocrStatus}>{ocrResult.validated ? 'CÉDULA VALIDADA' : 'VALIDACIÓN FALLIDA'}</Text>
                    {ocrResult.full_name && <Text style={s.ocrData}>Nombre: {ocrResult.full_name}</Text>}
                    {ocrResult.cedula_number && <Text style={s.ocrData}>Número: {ocrResult.cedula_number}</Text>}
                  </View>
                </View>
              )}

              {/* Badges Section */}
              <Text style={[s.sectionTitle, {marginTop:24}]}>INSIGNIAS DE ESPECIALISTA</Text>
              <View style={s.badgesGrid}>
                {['Penal', 'Civil', 'Laboral', 'Mercantil', 'Fiscal', 'Familiar'].map(spec => (
                  <View key={spec} style={s.badgeItem}>
                    <View style={s.badgeIcon}><Feather name="award" size={18} color="#52525B" /></View>
                    <Text style={s.badgeLabel}>{spec}</Text>
                    <Text style={s.badgeLocked}>Bloqueado</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}

        {activeSection === 'plans' && (
          <>
            {PLANS.map(p => (
              <View key={p.id} style={[s.planCard, user?.subscription === p.id && s.planActive]}>
                {user?.subscription === p.id && <View style={s.currentBadge}><Text style={s.currentTxt}>ACTUAL</Text></View>}
                <Text style={s.planName}>{p.name}</Text>
                <Text style={s.planPrice}>{p.price === null ? 'CONTACTAR' : p.price === 0 ? 'GRATIS' : `$${p.price} MXN/mes`}</Text>
                <Text style={s.planTokens}>{p.tokens.toLocaleString()} tokens/mes</Text>
                {p.features?.map((f: string, i: number) => (
                  <View key={i} style={s.featureRow}><Feather name="check" size={12} color="#10B981" /><Text style={s.featureTxt}>{f}</Text></View>
                ))}
                {p.price !== null && p.price > 0 && user?.subscription !== p.id && (
                  <TouchableOpacity style={s.subscribeBtn} onPress={() => handleSubscribe(p.id)}>
                    <Text style={s.subscribeTxt}>SUSCRIBIRSE</Text>
                  </TouchableOpacity>
                )}
                {p.price === null && (
                  <TouchableOpacity style={[s.subscribeBtn, {backgroundColor: '#18181B'}]}>
                    <Text style={[s.subscribeTxt, {color:'#A1A1AA'}]}>CONTACTAR VENTAS</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        {activeSection === 'security' && (
          <>
            {/* EU AI Act Compliance */}
            <View style={s.euSection}>
              <View style={s.euHeader}>
                <Feather name="shield" size={18} color="#10B981" />
                <Text style={s.euTitle}>CUMPLIMIENTO EU AI ACT</Text>
              </View>
              {['Cifrado de datos end-to-end', 'Etiquetado de contenido generado por IA', 'Gestión de datos conforme RGPD', 'Transparencia algorítmica', 'Derecho al olvido implementado'].map((item, i) => (
                <View key={i} style={s.euItem}><Feather name="check" size={14} color="#10B981" /><Text style={s.euItemTxt}>{item}</Text></View>
              ))}
            </View>

            {/* Settings */}
            <View style={s.section}>
              <Text style={s.sectionTitle}>CONFIGURACIÓN</Text>
              {[{l:'Notificaciones',i:'bell'},{l:'Privacidad',i:'lock'},{l:'Idioma',i:'globe'},{l:'Términos y Condiciones',i:'file-text'},{l:'Ayuda',i:'help-circle'}].map(item => (
                <TouchableOpacity key={item.l} style={s.settingRow}>
                  <Feather name={item.i as any} size={18} color="#A1A1AA" />
                  <Text style={s.settingTxt}>{item.l}</Text>
                  <Feather name="chevron-right" size={18} color="#71717A" />
                </TouchableOpacity>
              ))}
            </View>

            {/* Cancel Policy */}
            <TouchableOpacity style={s.cancelPolicy}>
              <Feather name="info" size={16} color="#F59E0B" />
              <Text style={s.cancelTxt}>POLÍTICA DE CANCELACIÓN INMEDIATA</Text>
            </TouchableOpacity>
          </>
        )}

        <Text style={s.version}>JUXA INTELLIGENCE v2.0 | 2026</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadC: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  logoutBtn: { padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#EF444430' },
  tabsBar: { paddingHorizontal: 16, paddingVertical: 12, maxHeight: 56, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#18181B', marginRight: 8 },
  tabActive: { backgroundColor: '#2563EB' },
  tabTxt: { color: '#71717A', fontSize: 12, fontWeight: '600' },
  tabTxtActive: { color: '#FFF' },
  content: { padding: 20, paddingBottom: 40 },
  // Profile
  profileHeader: { alignItems: 'center', marginBottom: 24 },
  avatarLarge: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarLargeTxt: { color: '#FFF', fontSize: 28, fontWeight: '800' },
  userName: { color: '#FFF', fontSize: 20, fontWeight: '800' },
  userEmail: { color: '#71717A', fontSize: 13, marginTop: 2 },
  subBadge: { backgroundColor: '#2563EB20', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 4, marginTop: 8, borderWidth: 1, borderColor: '#2563EB' },
  subTxt: { color: '#2563EB', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#10B98120', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8, borderWidth: 1, borderColor: '#10B981' },
  verifiedTxt: { color: '#10B981', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  // Tokens
  tokenCard: { backgroundColor: '#09090B', borderRadius: 16, borderWidth: 1, borderColor: '#27272A', padding: 20, marginBottom: 20 },
  tokenHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  tokenTitle: { color: '#F59E0B', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  tokenBalance: { color: '#FFF', fontSize: 36, fontWeight: '800', marginBottom: 8 },
  tokenBar: { height: 6, backgroundColor: '#18181B', borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
  tokenFill: { height: '100%', backgroundColor: '#F59E0B', borderRadius: 3 },
  tokenSub: { color: '#71717A', fontSize: 11 },
  // Section
  section: { marginBottom: 20 },
  sectionTitle: { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 1, marginBottom: 12 },
  profileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  profileOption: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#18181B', borderWidth: 1, borderColor: '#27272A' },
  profileActive: { backgroundColor: '#2563EB20', borderColor: '#2563EB' },
  profileOptTxt: { color: '#A1A1AA', fontSize: 12, fontWeight: '600' },
  profileOptTxtActive: { color: '#2563EB' },
  // Cedula
  cedulaSection: { marginBottom: 20 },
  cedulaSub: { color: '#71717A', fontSize: 12, marginBottom: 16 },
  uploadBox: { height: 180, backgroundColor: '#09090B', borderRadius: 16, borderWidth: 2, borderColor: '#27272A', borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  uploadTxt: { color: '#2563EB', fontSize: 14, fontWeight: '700', marginTop: 12 },
  uploadSub: { color: '#71717A', fontSize: 11, marginTop: 4 },
  cedulaPreview: { width: '100%', height: '100%', borderRadius: 14 },
  ocrLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, backgroundColor: '#18181B', borderRadius: 12 },
  ocrLoadingTxt: { color: '#A1A1AA', fontSize: 13 },
  ocrResult: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 12, marginTop: 12 },
  ocrSuccess: { backgroundColor: '#10B98120', borderWidth: 1, borderColor: '#10B981' },
  ocrError: { backgroundColor: '#EF444420', borderWidth: 1, borderColor: '#EF4444' },
  ocrStatus: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  ocrData: { color: '#A1A1AA', fontSize: 12, marginTop: 2 },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  badgeItem: { width: '30%', alignItems: 'center', padding: 12, backgroundColor: '#09090B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A' },
  badgeIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  badgeLabel: { color: '#FFF', fontSize: 11, fontWeight: '600' },
  badgeLocked: { color: '#52525B', fontSize: 9, marginTop: 2 },
  // Plans
  planCard: { backgroundColor: '#09090B', borderRadius: 16, borderWidth: 1, borderColor: '#27272A', padding: 20, marginBottom: 14 },
  planActive: { borderColor: '#2563EB' },
  currentBadge: { backgroundColor: '#2563EB20', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', marginBottom: 8 },
  currentTxt: { color: '#2563EB', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  planName: { color: '#FFF', fontSize: 18, fontWeight: '800', marginBottom: 4 },
  planPrice: { color: '#2563EB', fontSize: 24, fontWeight: '800', marginBottom: 4 },
  planTokens: { color: '#A1A1AA', fontSize: 12, marginBottom: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  featureTxt: { color: '#A1A1AA', fontSize: 12 },
  subscribeBtn: { backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  subscribeTxt: { color: '#FFF', fontWeight: '700', fontSize: 13, letterSpacing: 1 },
  // EU Section
  euSection: { backgroundColor: '#09090B', borderRadius: 16, borderWidth: 1, borderColor: '#10B98130', padding: 20, marginBottom: 20 },
  euHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  euTitle: { color: '#10B981', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  euItem: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  euItemTxt: { color: '#A1A1AA', fontSize: 13 },
  // Settings
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  settingTxt: { color: '#FFF', fontSize: 14, flex: 1 },
  cancelPolicy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: '#F59E0B30' },
  cancelTxt: { color: '#F59E0B', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  version: { color: '#52525B', fontSize: 10, textAlign: 'center', marginTop: 20, letterSpacing: 0.5 },
});
