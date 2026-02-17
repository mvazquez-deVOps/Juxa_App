import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../../src/utils/api';
import { storage } from '../../src/utils/storage';

const { height: SH } = Dimensions.get('window');
const COLORS = ['#2563EB', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];

export default function AcademyTab() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [videos, setVideos] = useState<any[]>([]);
  const [rankings, setRankings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'feed' | 'ranking'>('feed');
  const [activeVideo, setActiveVideo] = useState(0);

  useEffect(() => { init(); }, []);

  const init = async () => {
    const t = await storage.getItem('session_token');
    if (!t) { router.replace('/'); return; }
    setToken(t);
    try {
      const [v, r] = await Promise.all([api.academy.videos(t), api.rankings.get(t)]);
      setVideos(v); setRankings(r);
    } catch {}
    setLoading(false);
  };

  const handleLike = async (vid: string) => {
    try {
      await api.academy.like(token, vid);
      setVideos(prev => prev.map(v => v.video_id === vid ? { ...v, likes: v.likes + 1 } : v));
    } catch {}
  };

  if (loading) return <View style={s.loadC}><ActivityIndicator size="large" color="#2563EB" /></View>;

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <Text style={s.headerTitle}>JUXA ACADEMY</Text>
        <View style={s.tabs}>
          <TouchableOpacity testID="tab-feed" style={[s.tab, activeTab === 'feed' && s.tabActive]} onPress={() => setActiveTab('feed')}>
            <Text style={[s.tabTxt, activeTab === 'feed' && s.tabTxtActive]}>FEED</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="tab-ranking" style={[s.tab, activeTab === 'ranking' && s.tabActive]} onPress={() => setActiveTab('ranking')}>
            <Text style={[s.tabTxt, activeTab === 'ranking' && s.tabTxtActive]}>RANKING</Text>
          </TouchableOpacity>
        </View>
      </View>

      {activeTab === 'feed' ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.feedContent} pagingEnabled snapToInterval={SH * 0.65} decelerationRate="fast">
          {videos.map((v, i) => (
            <View key={v.video_id} style={s.videoCard}>
              <View style={[s.videoBg, { backgroundColor: COLORS[i % COLORS.length] + '15' }]}>
                <View style={s.playOverlay}>
                  <Feather name="play" size={48} color="#FFF" />
                </View>
                {v.premium && <View style={s.premiumBadge}><Feather name="lock" size={10} color="#F59E0B" /><Text style={s.premiumTxt}>PREMIUM</Text></View>}
                <View style={s.durationBadge}><Text style={s.durationTxt}>{v.duration}</Text></View>
              </View>
              <View style={s.videoInfo}>
                <View style={s.videoInfoLeft}>
                  <Text style={s.videoTitle}>{v.title}</Text>
                  <Text style={s.videoCreator}>{v.creator}</Text>
                  <View style={s.videoCat}><Text style={[s.videoCatTxt, { color: COLORS[i % COLORS.length] }]}>{v.category}</Text></View>
                </View>
                <View style={s.videoActions}>
                  <TouchableOpacity testID={`like-${v.video_id}`} onPress={() => handleLike(v.video_id)} style={s.actionBtn}>
                    <Feather name="heart" size={18} color="#EF4444" />
                    <Text style={s.actionCount}>{v.likes}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.actionBtn}>
                    <Feather name="eye" size={18} color="#A1A1AA" />
                    <Text style={s.actionCount}>{v.views}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.actionBtn}>
                    <Feather name="share-2" size={18} color="#A1A1AA" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.rankContent}>
          <Text style={s.rankTitle}>RANKING DE CONFIANZA</Text>
          <Text style={s.rankSub}>Validado por pares (peer-review)</Text>
          {rankings.map((r: any, i: number) => (
            <View key={r.rank} style={s.rankCard}>
              <View style={[s.rankNum, i < 3 && s.rankTop]}><Text style={[s.rankNumTxt, i < 3 && { color: '#F59E0B' }]}>#{r.rank}</Text></View>
              <View style={s.rankInfo}>
                <Text style={s.rankName}>{r.name}</Text>
                <Text style={s.rankSpec}>{r.specialty}</Text>
                <View style={s.rankStats}>
                  <Text style={s.rankStat}>{r.cases_won} casos</Text>
                  <Text style={s.rankStat}>{r.reviews} reviews</Text>
                </View>
              </View>
              <View style={s.scoreCircle}>
                <Text style={s.scoreTxt}>{r.score}</Text>
                <Text style={s.scoreLbl}>SCORE</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadC: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 16 },
  headerTitle: { color: '#FFF', fontSize: 20, fontWeight: '800', letterSpacing: 1 },
  tabs: { flexDirection: 'row', marginTop: 14, gap: 8 },
  tab: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20, backgroundColor: '#18181B' },
  tabActive: { backgroundColor: '#2563EB' },
  tabTxt: { color: '#A1A1AA', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  tabTxtActive: { color: '#FFF' },
  feedContent: { padding: 16, paddingBottom: 40 },
  videoCard: { marginBottom: 20, borderRadius: 16, backgroundColor: '#09090B', borderWidth: 1, borderColor: '#27272A', overflow: 'hidden' },
  videoBg: { height: 200, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  playOverlay: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  premiumBadge: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#000', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#F59E0B' },
  premiumTxt: { color: '#F59E0B', fontSize: 10, fontWeight: '700' },
  durationBadge: { position: 'absolute', bottom: 12, right: 12, backgroundColor: '#000', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  durationTxt: { color: '#FFF', fontSize: 11, fontWeight: '600' },
  videoInfo: { flexDirection: 'row', padding: 14, justifyContent: 'space-between' },
  videoInfoLeft: { flex: 1, marginRight: 12 },
  videoTitle: { color: '#FFF', fontSize: 15, fontWeight: '700', marginBottom: 4 },
  videoCreator: { color: '#A1A1AA', fontSize: 12, marginBottom: 6 },
  videoCat: { borderWidth: 1, borderColor: '#27272A', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  videoCatTxt: { fontSize: 10, fontWeight: '700' },
  videoActions: { alignItems: 'center', gap: 12 },
  actionBtn: { alignItems: 'center' },
  actionCount: { color: '#71717A', fontSize: 10, marginTop: 2 },
  // Rankings
  rankContent: { padding: 20, paddingBottom: 40 },
  rankTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  rankSub: { color: '#71717A', fontSize: 12, marginBottom: 20 },
  rankCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#09090B', borderRadius: 14, borderWidth: 1, borderColor: '#27272A', padding: 14, marginBottom: 10, gap: 12 },
  rankNum: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center' },
  rankTop: { backgroundColor: '#F59E0B20', borderWidth: 1, borderColor: '#F59E0B' },
  rankNumTxt: { color: '#A1A1AA', fontSize: 14, fontWeight: '800' },
  rankInfo: { flex: 1 },
  rankName: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  rankSpec: { color: '#2563EB', fontSize: 11, fontWeight: '600' },
  rankStats: { flexDirection: 'row', gap: 12, marginTop: 4 },
  rankStat: { color: '#71717A', fontSize: 10 },
  scoreCircle: { width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: '#2563EB', justifyContent: 'center', alignItems: 'center' },
  scoreTxt: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  scoreLbl: { color: '#71717A', fontSize: 7, fontWeight: '600', letterSpacing: 1 },
});
