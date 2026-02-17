import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, ActivityIndicator, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../../src/utils/api';
import { storage } from '../../src/utils/storage';

// Herramientas JUXA
const JUXA_TOOLS = [
  { id: 'lex-chat-pdf', name: 'Lex-Chat PDF', description: 'Sube un PDF y platica con él mediante RAG', icon: 'file-text', color: '#2563EB' },
  { id: 'teoria-caso', name: 'Teoría del Caso', description: 'Genera matriz de hechos, pruebas y fundamentos', icon: 'layers', color: '#10B981' },
  { id: 'predictor', name: 'Predictor Judicial', description: 'Simula probabilidad de victoria según rol', icon: 'trending-up', color: '#F59E0B' },
  { id: 'busqueda-legal', name: 'Búsqueda Legal', description: 'Busca en SCJN y Orden Jurídico Nacional', icon: 'search', color: '#8B5CF6' },
];

// Especialidades para crear JUXA
const SPECIALTIES = [
  { id: 'civil', name: 'Civil', icon: 'file-text' },
  { id: 'penal', name: 'Penal', icon: 'shield' },
  { id: 'laboral', name: 'Laboral', icon: 'briefcase' },
  { id: 'fiscal', name: 'Fiscal', icon: 'dollar-sign' },
  { id: 'mercantil', name: 'Mercantil', icon: 'briefcase' },
  { id: 'familia', name: 'Familia', icon: 'heart' },
  { id: 'amparo', name: 'Amparo', icon: 'award' },
  { id: 'admin', name: 'Administrativo', icon: 'clipboard' },
];

export default function AppsTab() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'tools' | 'juxa'>('tools');
  
  // JUXA Personalizados
  const [systemJuxas, setSystemJuxas] = useState<any[]>([]);
  const [customJuxas, setCustomJuxas] = useState<any[]>([]);
  const [selectedJuxa, setSelectedJuxa] = useState<any>(null);
  
  // Tools
  const [selectedTool, setSelectedTool] = useState<any>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatResponse, setChatResponse] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [roleSelected, setRoleSelected] = useState<'actor' | 'demandado' | 'juez' | null>(null);
  
  // Create JUXA Modal
  const [showCreateJuxa, setShowCreateJuxa] = useState(false);
  const [newJuxaName, setNewJuxaName] = useState('');
  const [newJuxaDesc, setNewJuxaDesc] = useState('');
  const [newJuxaSpecialty, setNewJuxaSpecialty] = useState('');
  const [newJuxaPrompt, setNewJuxaPrompt] = useState('');
  const [newJuxaPublic, setNewJuxaPublic] = useState(false);
  
  // Legal Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchAnalysis, setSearchAnalysis] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => { init(); }, []);

  const init = async () => {
    const t = await storage.getItem('session_token');
    if (!t) { router.replace('/'); return; }
    setToken(t);
    await loadJuxas(t);
    setLoading(false);
  };

  const loadJuxas = async (t: string) => {
    try {
      const data = await api.juxaCustom.list(t);
      setSystemJuxas(data.system || []);
      setCustomJuxas(data.custom || []);
    } catch {}
  };

  const handleToolAction = async () => {
    if (!chatInput.trim()) return;
    setChatLoading(true);
    setChatResponse('');
    
    try {
      if (selectedTool?.id === 'busqueda-legal') {
        // Búsqueda en fuentes legales
        const r = await api.legal.search(token, chatInput);
        setSearchResults(r.results || []);
        setSearchAnalysis(r.analysis || '');
        setChatResponse(r.analysis || 'No se encontraron resultados relevantes.');
      } else {
        let prompt = chatInput;
        if (selectedTool?.id === 'predictor' && roleSelected) {
          prompt = `[ROL: ${roleSelected.toUpperCase()}] ${chatInput}`;
        }
        const r = await api.tools.analyze(token, selectedTool.id, prompt);
        setChatResponse(r.result || r.response || 'Sin respuesta');
      }
    } catch (e) {
      setChatResponse('Error al procesar. Intente nuevamente.');
    }
    setChatLoading(false);
  };

  const handleJuxaChat = async () => {
    if (!chatInput.trim() || !selectedJuxa) return;
    setChatLoading(true);
    try {
      const r = await api.juxaCustom.chat(token, selectedJuxa.juxa_id, chatInput);
      setChatResponse(r.response || 'Sin respuesta');
    } catch {
      setChatResponse('Error al procesar.');
    }
    setChatLoading(false);
  };

  const createJuxa = async () => {
    if (!newJuxaName.trim() || !newJuxaPrompt.trim()) return;
    try {
      await api.juxaCustom.create(token, {
        name: newJuxaName,
        description: newJuxaDesc,
        specialty: newJuxaSpecialty,
        system_prompt: newJuxaPrompt,
        is_public: newJuxaPublic
      });
      await loadJuxas(token);
      setShowCreateJuxa(false);
      setNewJuxaName('');
      setNewJuxaDesc('');
      setNewJuxaSpecialty('');
      setNewJuxaPrompt('');
      setNewJuxaPublic(false);
    } catch {}
  };

  if (loading) return (
    <View style={s.loadC}>
      <ActivityIndicator size="large" color="#2563EB" />
    </View>
  );

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.headerTitle}>JUXA APPS</Text>
        <View style={s.tabs}>
          <TouchableOpacity 
            style={[s.tab, activeTab === 'tools' && s.tabActive]} 
            onPress={() => setActiveTab('tools')}
          >
            <Feather name="grid" size={16} color={activeTab === 'tools' ? '#FFF' : '#71717A'} />
            <Text style={[s.tabTxt, activeTab === 'tools' && s.tabTxtActive]}>Herramientas</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[s.tab, activeTab === 'juxa' && s.tabActive]} 
            onPress={() => setActiveTab('juxa')}
          >
            <MaterialCommunityIcons name="robot" size={16} color={activeTab === 'juxa' ? '#FFF' : '#71717A'} />
            <Text style={[s.tabTxt, activeTab === 'juxa' && s.tabTxtActive]}>JUXA Custom</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={s.content} showsVerticalScrollIndicator={false}>
        {activeTab === 'tools' ? (
          /* TOOLS TAB */
          <View>
            <Text style={s.sectionTitle}>HERRAMIENTAS JUXA</Text>
            <View style={s.toolsGrid}>
              {JUXA_TOOLS.map(tool => (
                <TouchableOpacity 
                  key={tool.id} 
                  style={[s.toolCard, selectedTool?.id === tool.id && s.toolCardActive]}
                  onPress={() => { setSelectedTool(tool); setChatResponse(''); setSearchResults([]); }}
                >
                  <View style={[s.toolIcon, { backgroundColor: tool.color + '20' }]}>
                    <Feather name={tool.icon as any} size={24} color={tool.color} />
                  </View>
                  <Text style={s.toolName}>{tool.name}</Text>
                  <Text style={s.toolDesc}>{tool.description}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {selectedTool && (
              <View style={s.toolPanel}>
                <Text style={s.panelTitle}>{selectedTool.name.toUpperCase()}</Text>
                
                {selectedTool.id === 'predictor' && (
                  <View style={s.roleSelector}>
                    <Text style={s.roleLbl}>SELECCIONA TU ROL:</Text>
                    <View style={s.roleOptions}>
                      {(['actor', 'demandado', 'juez'] as const).map(role => (
                        <TouchableOpacity 
                          key={role}
                          style={[s.roleBtn, roleSelected === role && s.roleBtnActive]}
                          onPress={() => setRoleSelected(role)}
                        >
                          <Text style={[s.roleTxt, roleSelected === role && s.roleTxtActive]}>
                            {role.toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <TextInput
                  style={s.toolInput}
                  placeholder={
                    selectedTool.id === 'busqueda-legal' 
                      ? "Busca jurisprudencia, leyes, artículos..." 
                      : "Describe tu caso o situación legal..."
                  }
                  placeholderTextColor="#52525B"
                  value={chatInput}
                  onChangeText={setChatInput}
                  multiline
                />

                <TouchableOpacity 
                  style={[s.toolActionBtn, !chatInput.trim() && s.toolActionBtnDisabled]}
                  onPress={handleToolAction}
                  disabled={chatLoading || !chatInput.trim()}
                >
                  {chatLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <Feather name={selectedTool.id === 'busqueda-legal' ? 'search' : 'zap'} size={18} color="#FFF" />
                      <Text style={s.toolActionTxt}>
                        {selectedTool.id === 'busqueda-legal' ? 'BUSCAR EN FUENTES OFICIALES' : 'ANALIZAR'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {/* Search Results */}
                {selectedTool.id === 'busqueda-legal' && searchResults.length > 0 && (
                  <View style={s.searchResults}>
                    <Text style={s.resultsTitle}>RESULTADOS ({searchResults.length})</Text>
                    {searchResults.map((r, i) => (
                      <View key={i} style={s.resultCard}>
                        <View style={s.resultHeader}>
                          <Text style={s.resultSource}>{r.source}</Text>
                          <View style={[s.resultType, { backgroundColor: r.type === 'jurisprudencia' ? '#2563EB20' : '#10B98120' }]}>
                            <Text style={[s.resultTypeTxt, { color: r.type === 'jurisprudencia' ? '#2563EB' : '#10B981' }]}>
                              {r.type?.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        <Text style={s.resultTitle}>{r.title}</Text>
                        {r.text && <Text style={s.resultText} numberOfLines={3}>{r.text}</Text>}
                      </View>
                    ))}
                  </View>
                )}

                {chatResponse && (
                  <View style={s.responseBox}>
                    <View style={s.euBanner}>
                      <Feather name="info" size={12} color="#F59E0B" />
                      <Text style={s.euTxt}>RESPUESTA IA - EU AI ACT - VALIDAR CON PROFESIONAL</Text>
                    </View>
                    <ScrollView style={{ maxHeight: 300 }}>
                      <Text style={s.responseTxt}>{chatResponse}</Text>
                    </ScrollView>
                  </View>
                )}
              </View>
            )}
          </View>
        ) : (
          /* JUXA PERSONALIZADOS TAB */
          <View>
            <View style={s.juxaHeader}>
              <Text style={s.sectionTitle}>JUXA PERSONALIZADOS</Text>
              <TouchableOpacity style={s.createJuxaBtn} onPress={() => setShowCreateJuxa(true)}>
                <Feather name="plus" size={16} color="#FFF" />
                <Text style={s.createJuxaTxt}>CREAR</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.subTitle}>DEL SISTEMA</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.juxaScroll}>
              {systemJuxas.map(juxa => (
                <TouchableOpacity 
                  key={juxa.juxa_id} 
                  style={[s.juxaCard, selectedJuxa?.juxa_id === juxa.juxa_id && s.juxaCardActive]}
                  onPress={() => { setSelectedJuxa(juxa); setChatResponse(''); }}
                >
                  <View style={[s.juxaIcon, { backgroundColor: juxa.color + '20' }]}>
                    <Feather name={juxa.icon as any || 'star'} size={20} color={juxa.color} />
                  </View>
                  <Text style={s.juxaName}>{juxa.name}</Text>
                  <Text style={s.juxaSpecialty}>{juxa.specialty}</Text>
                  <View style={s.juxaStats}>
                    <Feather name="zap" size={10} color="#F59E0B" />
                    <Text style={s.juxaUses}>{(juxa.uses / 1000).toFixed(1)}k usos</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {customJuxas.length > 0 && (
              <>
                <Text style={s.subTitle}>TUS JUXA</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.juxaScroll}>
                  {customJuxas.map(juxa => (
                    <TouchableOpacity 
                      key={juxa.juxa_id} 
                      style={[s.juxaCard, selectedJuxa?.juxa_id === juxa.juxa_id && s.juxaCardActive]}
                      onPress={() => { setSelectedJuxa(juxa); setChatResponse(''); }}
                    >
                      <View style={[s.juxaIcon, { backgroundColor: (juxa.color || '#2563EB') + '20' }]}>
                        <Feather name={juxa.icon as any || 'star'} size={20} color={juxa.color || '#2563EB'} />
                      </View>
                      <Text style={s.juxaName}>{juxa.name}</Text>
                      <Text style={s.juxaSpecialty}>{juxa.specialty}</Text>
                      {juxa.is_public && (
                        <View style={s.publicBadge}>
                          <Feather name="globe" size={10} color="#10B981" />
                          <Text style={s.publicTxt}>Público</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            {selectedJuxa && (
              <View style={s.juxaChatPanel}>
                <View style={s.juxaChatHeader}>
                  <View style={[s.juxaIconLg, { backgroundColor: (selectedJuxa.color || '#2563EB') + '20' }]}>
                    <Feather name={selectedJuxa.icon as any || 'star'} size={24} color={selectedJuxa.color || '#2563EB'} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.juxaChatName}>{selectedJuxa.name}</Text>
                    <Text style={s.juxaChatDesc}>{selectedJuxa.description}</Text>
                  </View>
                </View>

                <TextInput
                  style={s.juxaChatInput}
                  placeholder={`Escribe tu consulta para ${selectedJuxa.name}...`}
                  placeholderTextColor="#52525B"
                  value={chatInput}
                  onChangeText={setChatInput}
                  multiline
                />

                <TouchableOpacity 
                  style={[s.juxaChatBtn, !chatInput.trim() && s.juxaChatBtnDisabled]}
                  onPress={handleJuxaChat}
                  disabled={chatLoading || !chatInput.trim()}
                >
                  {chatLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <Feather name="send" size={18} color="#FFF" />
                      <Text style={s.juxaChatBtnTxt}>CONSULTAR</Text>
                    </>
                  )}
                </TouchableOpacity>

                {chatResponse && (
                  <View style={s.responseBox}>
                    <View style={s.euBanner}>
                      <Feather name="info" size={12} color="#F59E0B" />
                      <Text style={s.euTxt}>RESPUESTA {selectedJuxa.name.toUpperCase()} - EU AI ACT</Text>
                    </View>
                    <ScrollView style={{ maxHeight: 300 }}>
                      <Text style={s.responseTxt}>{chatResponse}</Text>
                    </ScrollView>
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Create JUXA Modal */}
      <Modal visible={showCreateJuxa} animationType="slide" transparent>
        <KeyboardAvoidingView style={s.modalOv} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.createModal}>
            <View style={s.createHeader}>
              <Text style={s.createTitle}>CREAR JUXA PERSONALIZADO</Text>
              <TouchableOpacity onPress={() => setShowCreateJuxa(false)}>
                <Feather name="x" size={22} color="#A1A1AA" />
              </TouchableOpacity>
            </View>

            <ScrollView style={s.createContent}>
              <Text style={s.inputLabel}>NOMBRE</Text>
              <TextInput
                style={s.createInput}
                placeholder="Ej: JUXA Fiscal Experto"
                placeholderTextColor="#52525B"
                value={newJuxaName}
                onChangeText={setNewJuxaName}
              />

              <Text style={s.inputLabel}>DESCRIPCIÓN</Text>
              <TextInput
                style={s.createInput}
                placeholder="Describe qué hace este JUXA..."
                placeholderTextColor="#52525B"
                value={newJuxaDesc}
                onChangeText={setNewJuxaDesc}
              />

              <Text style={s.inputLabel}>ESPECIALIDAD</Text>
              <View style={s.specialtyGrid}>
                {SPECIALTIES.map(sp => (
                  <TouchableOpacity 
                    key={sp.id}
                    style={[s.specialtyBtn, newJuxaSpecialty === sp.id && s.specialtyBtnActive]}
                    onPress={() => setNewJuxaSpecialty(sp.id)}
                  >
                    <Feather name={sp.icon as any} size={14} color={newJuxaSpecialty === sp.id ? '#FFF' : '#A1A1AA'} />
                    <Text style={[s.specialtyTxt, newJuxaSpecialty === sp.id && s.specialtyTxtActive]}>{sp.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={s.inputLabel}>INSTRUCCIONES (PROMPT)</Text>
              <TextInput
                style={[s.createInput, { minHeight: 120 }]}
                placeholder="Define cómo debe comportarse este JUXA. Ej: Eres un experto en derecho fiscal mexicano, especializado en ISR e IVA..."
                placeholderTextColor="#52525B"
                value={newJuxaPrompt}
                onChangeText={setNewJuxaPrompt}
                multiline
              />

              <TouchableOpacity 
                style={s.publicToggle}
                onPress={() => setNewJuxaPublic(!newJuxaPublic)}
              >
                <View style={[s.checkbox, newJuxaPublic && s.checkboxActive]}>
                  {newJuxaPublic && <Feather name="check" size={12} color="#FFF" />}
                </View>
                <Text style={s.publicLabel}>Hacer público (otros usuarios pueden usarlo)</Text>
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity 
              style={[s.createBtn, (!newJuxaName.trim() || !newJuxaPrompt.trim()) && s.createBtnDisabled]}
              onPress={createJuxa}
              disabled={!newJuxaName.trim() || !newJuxaPrompt.trim()}
            >
              <Feather name="plus-circle" size={18} color="#FFF" />
              <Text style={s.createBtnTxt}>CREAR JUXA</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadC: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  
  // Header
  header: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', letterSpacing: 2, marginBottom: 12 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 8, backgroundColor: '#18181B' },
  tabActive: { backgroundColor: '#2563EB' },
  tabTxt: { color: '#71717A', fontSize: 12, fontWeight: '600' },
  tabTxtActive: { color: '#FFF' },
  
  // Content
  content: { flex: 1, padding: 16 },
  sectionTitle: { color: '#FFF', fontSize: 14, fontWeight: '700', letterSpacing: 1, marginBottom: 12 },
  subTitle: { color: '#A1A1AA', fontSize: 11, fontWeight: '600', letterSpacing: 1, marginTop: 16, marginBottom: 8 },
  
  // Tools Grid
  toolsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  toolCard: { width: '47%', backgroundColor: '#09090B', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#27272A' },
  toolCardActive: { borderColor: '#2563EB' },
  toolIcon: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  toolName: { color: '#FFF', fontSize: 13, fontWeight: '700', marginBottom: 4 },
  toolDesc: { color: '#71717A', fontSize: 11, lineHeight: 16 },
  
  // Tool Panel
  toolPanel: { marginTop: 20, backgroundColor: '#09090B', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#27272A' },
  panelTitle: { color: '#2563EB', fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: 16 },
  roleSelector: { marginBottom: 16 },
  roleLbl: { color: '#A1A1AA', fontSize: 10, fontWeight: '600', letterSpacing: 1, marginBottom: 8 },
  roleOptions: { flexDirection: 'row', gap: 8 },
  roleBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: '#18181B', alignItems: 'center', borderWidth: 1, borderColor: '#27272A' },
  roleBtnActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  roleTxt: { color: '#71717A', fontSize: 11, fontWeight: '600' },
  roleTxtActive: { color: '#FFF' },
  toolInput: { backgroundColor: '#18181B', borderRadius: 8, padding: 12, color: '#FFF', fontSize: 14, minHeight: 80, borderWidth: 1, borderColor: '#27272A', textAlignVertical: 'top' },
  toolActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2563EB', borderRadius: 8, paddingVertical: 14, marginTop: 12 },
  toolActionBtnDisabled: { backgroundColor: '#27272A' },
  toolActionTxt: { color: '#FFF', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  
  // Search Results
  searchResults: { marginTop: 16 },
  resultsTitle: { color: '#A1A1AA', fontSize: 10, fontWeight: '600', letterSpacing: 1, marginBottom: 8 },
  resultCard: { backgroundColor: '#18181B', borderRadius: 8, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#27272A' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  resultSource: { color: '#71717A', fontSize: 10, fontWeight: '600' },
  resultType: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  resultTypeTxt: { fontSize: 9, fontWeight: '700' },
  resultTitle: { color: '#FFF', fontSize: 13, fontWeight: '600', marginBottom: 4 },
  resultText: { color: '#A1A1AA', fontSize: 11, lineHeight: 16 },
  
  // Response Box
  responseBox: { marginTop: 16, backgroundColor: '#0C1829', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#1E3A5F' },
  euBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, backgroundColor: '#F59E0B10', borderRadius: 6, padding: 6 },
  euTxt: { color: '#F59E0B', fontSize: 9, fontWeight: '600', letterSpacing: 0.5 },
  responseTxt: { color: '#FFF', fontSize: 13, lineHeight: 20 },
  
  // JUXA Cards
  juxaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  createJuxaBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#2563EB', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6 },
  createJuxaTxt: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  juxaScroll: { marginBottom: 8 },
  juxaCard: { width: 140, backgroundColor: '#09090B', borderRadius: 12, padding: 12, marginRight: 10, borderWidth: 1, borderColor: '#27272A' },
  juxaCardActive: { borderColor: '#2563EB' },
  juxaIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  juxaName: { color: '#FFF', fontSize: 12, fontWeight: '700', marginBottom: 2 },
  juxaSpecialty: { color: '#71717A', fontSize: 10 },
  juxaStats: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  juxaUses: { color: '#F59E0B', fontSize: 10 },
  publicBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  publicTxt: { color: '#10B981', fontSize: 10 },
  
  // JUXA Chat Panel
  juxaChatPanel: { marginTop: 20, backgroundColor: '#09090B', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#27272A' },
  juxaChatHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  juxaIconLg: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  juxaChatName: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  juxaChatDesc: { color: '#71717A', fontSize: 11 },
  juxaChatInput: { backgroundColor: '#18181B', borderRadius: 8, padding: 12, color: '#FFF', fontSize: 14, minHeight: 80, borderWidth: 1, borderColor: '#27272A', textAlignVertical: 'top' },
  juxaChatBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2563EB', borderRadius: 8, paddingVertical: 14, marginTop: 12 },
  juxaChatBtnDisabled: { backgroundColor: '#27272A' },
  juxaChatBtnTxt: { color: '#FFF', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  
  // Create Modal
  modalOv: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  createModal: { backgroundColor: '#09090B', borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%', borderWidth: 1, borderColor: '#27272A' },
  createHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  createTitle: { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 1 },
  createContent: { padding: 16 },
  inputLabel: { color: '#A1A1AA', fontSize: 10, fontWeight: '600', letterSpacing: 1, marginBottom: 6, marginTop: 12 },
  createInput: { backgroundColor: '#18181B', borderRadius: 8, padding: 12, color: '#FFF', fontSize: 14, borderWidth: 1, borderColor: '#27272A' },
  specialtyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  specialtyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6, backgroundColor: '#18181B', borderWidth: 1, borderColor: '#27272A' },
  specialtyBtnActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  specialtyTxt: { color: '#A1A1AA', fontSize: 11 },
  specialtyTxtActive: { color: '#FFF' },
  publicToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: '#27272A', backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center' },
  checkboxActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  publicLabel: { color: '#A1A1AA', fontSize: 12 },
  createBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2563EB', margin: 16, paddingVertical: 14, borderRadius: 10 },
  createBtnDisabled: { backgroundColor: '#27272A' },
  createBtnTxt: { color: '#FFF', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
});
