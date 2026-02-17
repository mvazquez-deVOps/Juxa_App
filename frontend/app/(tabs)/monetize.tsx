import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Platform, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { api } from '../../src/utils/api';
import { storage } from '../../src/utils/storage';

export default function MonetizeTab() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [token, setToken] = useState('');
  const [user, setUser] = useState<any>(null);
  const [activeSection, setActiveSection] = useState<'referrals' | 'plans' | 'creator'>('referrals');
  const [refStats, setRefStats] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [creatorData, setCreatorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [checkingPayment, setCheckingPayment] = useState(false);

  useEffect(() => { init(); }, []);
  useEffect(() => { if (params.session_id && token) pollPayment(params.session_id as string); }, [params.session_id, token]);

  const init = async () => {
    const t = await storage.getItem('session_token');
    if (!t) { router.replace('/'); return; }
    setToken(t);
    try {
      const [u, rs, p, cd] = await Promise.all([api.auth.me(t), api.referrals.stats(t), api.subscriptions.plans(), api.creator.dashboard(t)]);
      setUser(u); setRefStats(rs); setPlans(p); setCreatorData(cd);
    } catch {}
    setLoading(false);
  };

  const pollPayment = async (sessionId: string) => {
    setCheckingPayment(true);
    let attempts = 0;
    const poll = async () => {
      if (attempts >= 5) { setCheckingPayment(false); return; }
      try {
        const status = await api.subscriptions.status(token, sessionId);
        if (status.payment_status === 'paid') {
          const u = await api.auth.me(token);
          setUser(u);
          setCheckingPayment(false);
          return;
        }
      } catch {}
      attempts++;
      setTimeout(poll, 2000);
    };
    poll();
  };

  const handleSubscribe = async (planId: string) => {
    if (Platform.OS !== 'web') return;
    try {
      const originUrl = window.location.origin;
      const result = await api.subscriptions.checkout(token, planId, originUrl);
      if (result.url) window.location.href = result.url;
    } catch {}
  };

  const handleShare = async () => {
    if (refStats?.referral_link) {
      try { await Share.share({ message: `Únete a JUXA AI con mi código: ${refStats.referral_code}\n${refStats.referral_link}` }); } catch {}
    }
  };

  const becomeCreator = async () => {
    try {
      await api.creator.become(token);
      const cd = await api.creator.dashboard(token);
      setCreatorData(cd);
      setUser((prev: any) => prev ? { ...prev, is_creator: true } : prev);
    } catch {}
  };

  if (loading) return <View style={s.loadC}><ActivityIndicator size="large" color="#2563EB" /></View>;

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <Text style={s.headerTitle}>MONETIZAR</Text>
        <View style={s.tabs}>
          {[{id:'referrals',l:'Referidos'},{id:'plans',l:'Planes'},{id:'creator',l:'Creator Hub'}].map(t => (
            <TouchableOpacity key={t.id} testID={`tab-${t.id}`} style={[s.tab, activeSection === t.id && s.tabActive]} onPress={() => setActiveSection(t.id as any)}>
              <Text style={[s.tabTxt, activeSection === t.id && s.tabTxtActive]}>{t.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {checkingPayment && <View style={s.paymentBanner}><ActivityIndicator size="small" color="#10B981" /><Text style={s.paymentTxt}>Verificando pago...</Text></View>}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
        {activeSection === 'referrals' && refStats && (
          <>
            <View style={s.refCard}>
              <Text style={s.refTitle}>PROGRAMA DE EMBAJADORES</Text>
              <View style={s.codeBox}>
                <Text style={s.codeLabel}>TU CÓDIGO</Text>
                <Text style={s.code}>{refStats.referral_code}</Text>
              </View>
              <TouchableOpacity testID="share-ref" style={s.shareBtn} onPress={handleShare}>
                <Feather name="share-2" size={16} color="#FFF" /><Text style={s.shareTxt}>COMPARTIR ENLACE</Text>
              </TouchableOpacity>
              <View style={s.refCount}>
                <Text style={s.refCountNum}>{refStats.total_referrals}</Text>
                <Text style={s.refCountLabel}>REFERIDOS TOTALES</Text>
              </View>
            </View>
            <Text style={s.rewardsTitle}>RECOMPENSAS</Text>
            {refStats.rewards?.map((r: any, i: number) => (
              <View key={i} style={[s.rewardCard, r.unlocked && s.rewardUnlocked]}>
                <View style={s.rewardLeft}>
                  <View style={[s.rewardCircle, r.unlocked && s.rewardCircleActive]}>
                    {r.unlocked ? <Feather name="check" size={14} color="#10B981" /> : <Text style={s.rewardThreshold}>{r.threshold}</Text>}
                  </View>
                  <View>
                    <Text style={s.rewardTxt}>{r.reward}</Text>
                    <Text style={s.rewardSub}>{r.threshold} referido{r.threshold > 1 ? 's' : ''}</Text>
                  </View>
                </View>
                {r.unlocked && <View style={s.unlockedBadge}><Text style={s.unlockedTxt}>DESBLOQUEADO</Text></View>}
              </View>
            ))}
            {/* Progress bar */}
            <View style={s.progressBox}>
              <View style={s.progressBar}>
                <View style={[s.progressFill, { width: `${Math.min((refStats.total_referrals / 10) * 100, 100)}%` }]} />
              </View>
              <Text style={s.progressTxt}>{refStats.total_referrals}/10 para Premio Máximo</Text>
            </View>
          </>
        )}

        {activeSection === 'plans' && (
          <>
            {plans.map(p => (
              <View key={p.plan_id} style={[s.planCard, user?.subscription === p.plan_id && s.planActive]}>
                {user?.subscription === p.plan_id && <View style={s.currentBadge}><Text style={s.currentTxt}>ACTUAL</Text></View>}
                <Text style={s.planName}>{p.name}</Text>
                <Text style={s.planPrice}>{p.price === 0 ? 'GRATIS' : `$${p.price}/mes`}</Text>
                <Text style={s.planTokens}>{p.tokens_monthly.toLocaleString()} tokens/mes</Text>
                {p.features?.map((f: string, i: number) => (
                  <View key={i} style={s.featureRow}><Feather name="check" size={12} color="#10B981" /><Text style={s.featureTxt}>{f}</Text></View>
                ))}
                {p.price > 0 && user?.subscription !== p.plan_id && (
                  <TouchableOpacity testID={`subscribe-${p.plan_id}`} style={s.subscribeBtn} onPress={() => handleSubscribe(p.plan_id)}>
                    <Text style={s.subscribeTxt}>SUSCRIBIRSE</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        {activeSection === 'creator' && (
          <>
            {!creatorData?.is_creator ? (
              <View style={s.creatorCTA}>
                <MaterialCommunityIcons name="star-shooting" size={48} color="#2563EB" />
                <Text style={s.ctaTitle}>CONVIÉRTETE EN CREADOR</Text>
                <Text style={s.ctaSub}>Monetiza tu conocimiento legal. Publica Gems, videos y plantillas.</Text>
                <TouchableOpacity testID="become-creator" style={s.ctaBtn} onPress={becomeCreator}>
                  <Text style={s.ctaBtnTxt}>ACTIVAR CREATOR HUB</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={s.statsGrid}>
                  {[{l:'Ganancias',v:`$${creatorData.total_earnings}`,c:'#10B981'},{l:'Visualizaciones',v:creatorData.total_views,c:'#2563EB'},{l:'Conversión',v:`${creatorData.conversion_rate}%`,c:'#F59E0B'},{l:'Gems',v:creatorData.gems_published,c:'#8B5CF6'}].map((st, i) => (
                    <View key={i} style={s.statCard}>
                      <Text style={[s.statVal, {color: st.c}]}>{st.v}</Text>
                      <Text style={s.statLabel}>{st.l}</Text>
                    </View>
                  ))}
                </View>
                <Text style={s.chartTitle}>GANANCIAS MENSUALES</Text>
                <View style={s.chartContainer}>
                  {creatorData.monthly_earnings?.map((m: any, i: number) => (
                    <View key={i} style={s.chartBar}>
                      <View style={[s.bar, { height: Math.max(20, (m.amount / 800) * 120) }]} />
                      <Text style={s.barLabel}>{m.month}</Text>
                      <Text style={s.barVal}>${m.amount}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadC: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 16 },
  headerTitle: { color: '#FFF', fontSize: 20, fontWeight: '800', letterSpacing: 1 },
  tabs: { flexDirection: 'row', marginTop: 14, gap: 6 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#18181B' },
  tabActive: { backgroundColor: '#2563EB' },
  tabTxt: { color: '#A1A1AA', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  tabTxtActive: { color: '#FFF' },
  content: { padding: 16, paddingBottom: 40 },
  paymentBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#10B98120', paddingHorizontal: 16, paddingVertical: 10, marginHorizontal: 16, borderRadius: 10 },
  paymentTxt: { color: '#10B981', fontSize: 13, fontWeight: '600' },
  // Referrals
  refCard: { backgroundColor: '#09090B', borderRadius: 16, borderWidth: 1, borderColor: '#27272A', padding: 20, marginBottom: 20, alignItems: 'center' },
  refTitle: { color: '#2563EB', fontSize: 13, fontWeight: '800', letterSpacing: 2, marginBottom: 16 },
  codeBox: { backgroundColor: '#18181B', borderRadius: 12, padding: 16, width: '100%', alignItems: 'center', marginBottom: 14, borderWidth: 1, borderColor: '#27272A' },
  codeLabel: { color: '#71717A', fontSize: 10, fontWeight: '600', letterSpacing: 1, marginBottom: 4 },
  code: { color: '#FFF', fontSize: 22, fontWeight: '800', letterSpacing: 3 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 24, marginBottom: 16 },
  shareTxt: { color: '#FFF', fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  refCount: { alignItems: 'center' },
  refCountNum: { color: '#FFF', fontSize: 32, fontWeight: '800' },
  refCountLabel: { color: '#71717A', fontSize: 10, letterSpacing: 1 },
  rewardsTitle: { color: '#FFF', fontSize: 16, fontWeight: '800', marginBottom: 12, letterSpacing: 0.5 },
  rewardCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#09090B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A', padding: 14, marginBottom: 8 },
  rewardUnlocked: { borderColor: '#10B981', backgroundColor: '#10B98110' },
  rewardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rewardCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#27272A' },
  rewardCircleActive: { backgroundColor: '#10B98120', borderColor: '#10B981' },
  rewardThreshold: { color: '#71717A', fontSize: 12, fontWeight: '700' },
  rewardTxt: { color: '#FFF', fontSize: 13, fontWeight: '600' },
  rewardSub: { color: '#71717A', fontSize: 10 },
  unlockedBadge: { backgroundColor: '#10B98120', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  unlockedTxt: { color: '#10B981', fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  progressBox: { marginTop: 16 },
  progressBar: { height: 8, backgroundColor: '#18181B', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 4 },
  progressTxt: { color: '#71717A', fontSize: 11, marginTop: 6, textAlign: 'center' },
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
  // Creator Hub
  creatorCTA: { alignItems: 'center', padding: 40, backgroundColor: '#09090B', borderRadius: 20, borderWidth: 1, borderColor: '#27272A' },
  ctaTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', marginTop: 16, marginBottom: 8, letterSpacing: 1 },
  ctaSub: { color: '#A1A1AA', fontSize: 13, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  ctaBtn: { backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 32 },
  ctaBtnTxt: { color: '#FFF', fontWeight: '700', fontSize: 13, letterSpacing: 1 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  statCard: { width: '47%', backgroundColor: '#09090B', borderRadius: 14, borderWidth: 1, borderColor: '#27272A', padding: 16, alignItems: 'center' },
  statVal: { fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#71717A', fontSize: 10, marginTop: 4, fontWeight: '600', letterSpacing: 0.5 },
  chartTitle: { color: '#FFF', fontSize: 14, fontWeight: '800', marginBottom: 12, letterSpacing: 0.5 },
  chartContainer: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: '#09090B', borderRadius: 14, borderWidth: 1, borderColor: '#27272A', padding: 20, height: 180, alignItems: 'flex-end' },
  chartBar: { alignItems: 'center', gap: 6 },
  bar: { width: 40, backgroundColor: '#2563EB', borderRadius: 6 },
  barLabel: { color: '#71717A', fontSize: 10 },
  barVal: { color: '#FFF', fontSize: 11, fontWeight: '700' },
});
