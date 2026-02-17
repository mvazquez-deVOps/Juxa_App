import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, 
  KeyboardAvoidingView, Platform, ActivityIndicator, Animated, 
  Dimensions, Modal, Keyboard, Alert, Clipboard
} from 'react-native';
import { useRouter } from 'expo-router';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api } from '../../src/utils/api';
import { storage } from '../../src/utils/storage';

const { width: SW } = Dimensions.get('window');
const SIDEBAR_W = Math.min(300, SW * 0.85);

const DOC_TYPES = [
  { id: 'demanda', label: 'Demanda', icon: 'file-text' },
  { id: 'contestacion', label: 'Contestación', icon: 'file-minus' },
  { id: 'contrato', label: 'Contrato', icon: 'edit-2' },
  { id: 'amparo', label: 'Amparo', icon: 'shield' },
  { id: 'oficio', label: 'Oficio', icon: 'mail' },
  { id: 'escrito', label: 'Escrito', icon: 'file' },
];

const CANVAS_ACTIONS = [
  { id: 'expand', label: 'Expandir', icon: 'maximize-2', color: '#2563EB' },
  { id: 'simplify', label: 'Simplificar', icon: 'minimize-2', color: '#10B981' },
  { id: 'fundamentar', label: 'Fundamentar', icon: 'book-open', color: '#F59E0B' },
  { id: 'tone', label: 'Tono Formal', icon: 'edit-3', color: '#8B5CF6' },
  { id: 'regenerate', label: 'Regenerar', icon: 'refresh-cw', color: '#EF4444' },
  { id: 'semantic', label: 'Análisis', icon: 'search', color: '#06B6D4' },
];

const ONBOARDING_QUESTIONS = [
  { id: 'profile', question: '¿Cuál es tu perfil profesional?', options: [
    { id: 'Postulante', label: 'Abogado Postulante', icon: 'briefcase' },
    { id: 'Estudiante', label: 'Estudiante de Derecho', icon: 'book' },
    { id: 'Juez', label: 'Juez / Magistrado', icon: 'award' },
    { id: 'Notario', label: 'Notario Público', icon: 'edit-3' },
    { id: 'Corporativo', label: 'Abogado Corporativo', icon: 'building' },
  ]},
  { id: 'specialty', question: '¿Cuál es tu especialidad principal?', options: [
    { id: 'civil', label: 'Derecho Civil', icon: 'file-text' },
    { id: 'penal', label: 'Derecho Penal', icon: 'shield' },
    { id: 'laboral', label: 'Derecho Laboral', icon: 'users' },
    { id: 'fiscal', label: 'Derecho Fiscal', icon: 'dollar-sign' },
    { id: 'mercantil', label: 'Derecho Mercantil', icon: 'trending-up' },
    { id: 'familiar', label: 'Derecho Familiar', icon: 'heart' },
    { id: 'amparo', label: 'Amparo / Constitucional', icon: 'star' },
    { id: 'admin', label: 'Derecho Administrativo', icon: 'clipboard' },
  ]},
  { id: 'experience', question: '¿Cuántos años de experiencia tienes?', options: [
    { id: '0', label: 'Menos de 1 año', icon: 'user' },
    { id: '3', label: '1-3 años', icon: 'user-plus' },
    { id: '7', label: '4-7 años', icon: 'users' },
    { id: '15', label: '8-15 años', icon: 'award' },
    { id: '20', label: 'Más de 15 años', icon: 'star' },
  ]},
  { id: 'style', question: '¿Cómo prefieres las respuestas de JUXA?', options: [
    { id: 'tecnico', label: 'Técnicas y Concisas', icon: 'zap' },
    { id: 'didactico', label: 'Didácticas y Explicativas', icon: 'book-open' },
    { id: 'formal', label: 'Formales y Detalladas', icon: 'file-text' },
  ]},
];

export default function MainScreen() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const canvasScrollRef = useRef<ScrollView>(null);
  const slideAnim = useRef(new Animated.Value(-SIDEBAR_W)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const menuAnim = useRef(new Animated.Value(0)).current;
  const modeAnim = useRef(new Animated.Value(0)).current;

  const [token, setToken] = useState('');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [mode, setMode] = useState<'chat' | 'canvas'>('chat');

  // Chat state
  const [consultations, setConsultations] = useState<any[]>([]);
  const [activeCon, setActiveCon] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [attachedFile, setAttachedFile] = useState<any>(null);

  // Canvas state
  const [canvasContent, setCanvasContent] = useState('');
  const [canvasTitle, setCanvasTitle] = useState('Nuevo Documento');
  const [canvasDocId, setCanvasDocId] = useState('');
  const [canvasDocType, setCanvasDocType] = useState('general');
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [selectionStart, setSelectionStart] = useState(0);
  const [selectionEnd, setSelectionEnd] = useState(0);
  const [showEditMenu, setShowEditMenu] = useState(false);
  const [showDocTypeModal, setShowDocTypeModal] = useState(false);
  const [canvasDocuments, setCanvasDocuments] = useState<any[]>([]);
  const [showResultModal, setShowResultModal] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [canvasGenerateText, setCanvasGenerateText] = useState('');
  const [canvasAttachedFile, setCanvasAttachedFile] = useState<any>(null);

  // Message action state
  const [selectedMessage, setSelectedMessage] = useState<any>(null);
  const [showMessageActions, setShowMessageActions] = useState(false);

  // Onboarding
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [onboardingAnswers, setOnboardingAnswers] = useState<Record<string, string>>({});

  // Semantic Analysis
  const [showSemanticModal, setShowSemanticModal] = useState(false);
  const [semanticText, setSemanticText] = useState('');
  const [semanticResult, setSemanticResult] = useState<any>(null);
  const [semanticLoading, setSemanticLoading] = useState(false);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'docs'>('chats');

  useEffect(() => { init(); setupKeyboard(); }, []);

  const setupKeyboard = () => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardHeight(e.endCoordinates.height));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => { showSub.remove(); hideSub.remove(); };
  };

  const init = async () => {
    try {
      const t = await storage.getItem('session_token');
      if (!t) { router.replace('/'); return; }
      setToken(t);
      const u = await api.auth.me(t);
      setUser(u);
      const tb = await api.tokens.balance(t);
      setTokenBalance(tb.balance || 0);
      try {
        const prefs = await api.profile.getPreferences(t);
        if (!prefs.onboarding_complete) setShowOnboarding(true);
      } catch { setShowOnboarding(true); }
      const cons = await api.consultations.list(t);
      setConsultations(cons);
      if (cons.length > 0) await loadCon(t, cons[0].consultation_id);
      else await newCon(t);
      await loadCanvasDocuments(t);
    } catch { router.replace('/'); }
    setLoading(false);
  };

  const toggleMode = (newMode: 'chat' | 'canvas') => {
    setMode(newMode);
    Animated.spring(modeAnim, { toValue: newMode === 'canvas' ? 1 : 0, useNativeDriver: false }).start();
    if (newMode === 'canvas') loadCanvasDocuments(token);
  };

  // Chat functions
  const loadCon = async (t: string, id: string) => {
    setActiveCon(id);
    const msgs = await api.messages.list(t, id);
    setMessages(msgs);
    setAnalysis(null);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const newCon = async (t?: string) => {
    const tk = t || token;
    const c = await api.consultations.create(tk);
    setConsultations(prev => [c, ...prev]);
    await loadCon(tk, c.consultation_id);
    closeSidebar();
  };

  const openSidebar = () => {
    setSidebarOpen(true);
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(overlayAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  const closeSidebar = () => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: -SIDEBAR_W, duration: 200, useNativeDriver: true }),
      Animated.timing(overlayAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => setSidebarOpen(false));
  };

  const handleSend = async () => {
    if ((!inputText.trim() && !attachedFile) || sending) return;
    const txt = inputText.trim();
    setInputText('');
    setSending(true);
    Keyboard.dismiss();
    const tempMsg = { message_id: `t_${Date.now()}`, consultation_id: activeCon, role: 'user', text: txt, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, tempMsg]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    try {
      const aiMsg = await api.messages.send(token, activeCon, txt, attachedFile?.name, attachedFile?.data);
      setMessages(prev => [...prev.filter(m => m.message_id !== tempMsg.message_id), tempMsg, aiMsg]);
      setAttachedFile(null);
      const cons = await api.consultations.list(token);
      setConsultations(cons);
      const tb = await api.tokens.balance(token);
      setTokenBalance(tb.balance || 0);
    } catch {
      setMessages(prev => [...prev, { message_id: `e_${Date.now()}`, role: 'assistant', text: 'Error. Intente nuevamente.', timestamp: new Date().toISOString() }]);
    }
    setSending(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleAttach = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: '*/*' });
      if (!r.canceled && r.assets?.[0]) {
        setAttachedFile({ name: r.assets[0].name, uri: r.assets[0].uri, data: '' });
      }
    } catch {}
  };

  // Message actions - Copy & Send to Canvas
  const copyMessage = (text: string) => {
    Clipboard.setString(text);
    Alert.alert('Copiado', 'Texto copiado al portapapeles');
    setShowMessageActions(false);
  };

  const sendToCanvas = (text: string) => {
    setCanvasContent(prev => prev ? prev + '\n\n' + text : text);
    toggleMode('canvas');
    setShowMessageActions(false);
    Alert.alert('Enviado', 'Texto agregado al Canvas');
  };

  const loadAnalysis = async () => {
    if (!activeCon) return;
    setShowAnalysis(true);
    setAnalysisLoading(true);
    try { setAnalysis(await api.analysis.get(token, activeCon)); } catch { setAnalysis(null); }
    setAnalysisLoading(false);
  };

  // Semantic Analysis - Full text analysis
  const runSemanticAnalysis = async (text?: string) => {
    const textToAnalyze = text || (mode === 'canvas' ? canvasContent : selectedText);
    if (!textToAnalyze.trim()) {
      Alert.alert('Error', 'No hay texto para analizar');
      return;
    }
    setSemanticText(textToAnalyze);
    setShowSemanticModal(true);
    setSemanticLoading(true);
    setSemanticResult(null);
    try {
      const result = await api.analysis.semantic(token, textToAnalyze);
      setSemanticResult(result);
      const tb = await api.tokens.balance(token);
      setTokenBalance(tb.balance || 0);
    } catch (e) {
      Alert.alert('Error', 'No se pudo realizar el análisis semántico');
      setShowSemanticModal(false);
    }
    setSemanticLoading(false);
  };

  // Canvas functions
  const loadCanvasDocuments = async (t?: string) => {
    try {
      const docs = await api.canvas.list(t || token);
      setCanvasDocuments(docs);
    } catch {}
  };

  const loadCanvasDoc = async (doc: any) => {
    try {
      const fullDoc = await api.canvas.get(token, doc.document_id);
      setCanvasDocId(fullDoc.document_id);
      setCanvasTitle(fullDoc.title);
      setCanvasContent(fullDoc.content);
      setCanvasDocType(fullDoc.document_type);
      closeSidebar();
    } catch {}
  };

  const createNewCanvas = async (docType: string) => {
    setShowDocTypeModal(false);
    setCanvasLoading(true);
    try {
      const doc = await api.canvas.create(token, 'Nuevo Documento', '', docType);
      setCanvasDocId(doc.document_id);
      setCanvasTitle(doc.title);
      setCanvasContent('');
      setCanvasDocType(docType);
      await loadCanvasDocuments();
    } catch {}
    setCanvasLoading(false);
  };

  // FIXED: Generate canvas content
  const generateCanvasContent = async () => {
    const prompt = canvasGenerateText.trim();
    if (!prompt) {
      Alert.alert('Error', 'Escribe una instrucción para generar contenido');
      return;
    }
    setCanvasLoading(true);
    try {
      // Create doc if not exists
      let docId = canvasDocId;
      if (!docId) {
        const doc = await api.canvas.create(token, canvasTitle || 'Nuevo Documento', '', canvasDocType);
        docId = doc.document_id;
        setCanvasDocId(docId);
      }
      
      console.log('Generating with:', { docType: canvasDocType, prompt, context: canvasContent?.substring(0, 100) });
      const result = await api.canvas.generate(token, canvasDocType, prompt, canvasContent);
      console.log('Generate result:', result);
      
      if (result && result.content) {
        // Reemplazar o añadir contenido según preferencia
        if (canvasContent && canvasContent.trim()) {
          // Si ya hay contenido, añadir al final
          setCanvasContent(prev => prev + '\n\n---\n\n' + result.content);
        } else {
          // Si está vacío, reemplazar
          setCanvasContent(result.content);
        }
        setCanvasGenerateText('');
        const tb = await api.tokens.balance(token);
        setTokenBalance(tb.balance || 0);
        await loadCanvasDocuments();
        Alert.alert('✅ Generado', `Documento creado exitosamente. Tokens usados: ${result.tokens_used}`);
      } else {
        Alert.alert('Error', 'No se recibió contenido del servidor');
      }
    } catch (e: any) {
      console.error('Generate error:', e);
      Alert.alert('Error', e.message || 'No se pudo generar el contenido');
    }
    setCanvasLoading(false);
  };

  // Canvas file attachment
  const handleCanvasAttach = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'] });
      if (!r.canceled && r.assets?.[0]) {
        const file = r.assets[0];
        setCanvasAttachedFile({ name: file.name, uri: file.uri });
        // Read file content if it's text
        if (file.mimeType === 'text/plain') {
          try {
            const content = await FileSystem.readAsStringAsync(file.uri);
            setCanvasContent(prev => prev ? prev + '\n\n--- Contenido de ' + file.name + ' ---\n\n' + content : content);
          } catch {}
        } else {
          Alert.alert('Archivo adjunto', `${file.name} agregado. El contenido se analizará con IA.`);
        }
      }
    } catch {}
  };

  const handleCanvasSelection = (e: any) => {
    const { start, end } = e.nativeEvent.selection;
    setSelectionStart(start);
    setSelectionEnd(end);
    if (end - start > 5) {
      setSelectedText(canvasContent.substring(start, end));
      setShowEditMenu(true);
      Animated.spring(menuAnim, { toValue: 1, useNativeDriver: true }).start();
    } else {
      setShowEditMenu(false);
      setSelectedText('');
    }
  };

  const executeCanvasAction = async (actionId: string) => {
    if (!selectedText.trim()) return;
    
    // Si es análisis semántico, usar función separada
    if (actionId === 'semantic') {
      setShowEditMenu(false);
      runSemanticAnalysis(selectedText);
      return;
    }
    
    setShowEditMenu(false);
    setCanvasLoading(true);
    try {
      const result = await api.canvas.edit(token, canvasDocId || 'temp', selectionStart, selectionEnd, actionId, selectedText, canvasContent.substring(0, 200));
      setAiResult(result.edited_text);
      setShowResultModal(true);
      const tb = await api.tokens.balance(token);
      setTokenBalance(tb.balance || 0);
    } catch {
      Alert.alert('Error', 'No se pudo procesar la acción');
    }
    setCanvasLoading(false);
  };

  const applyAiResult = () => {
    if (selectionStart !== selectionEnd && selectedText) {
      const newContent = canvasContent.substring(0, selectionStart) + aiResult + canvasContent.substring(selectionEnd);
      setCanvasContent(newContent);
    } else {
      setCanvasContent(prev => prev ? prev + '\n\n' + aiResult : aiResult);
    }
    setShowResultModal(false);
    setAiResult('');
    setSelectedText('');
  };

  const saveCanvas = async () => {
    if (!canvasDocId && !canvasContent.trim()) {
      Alert.alert('Error', 'No hay contenido para guardar');
      return;
    }
    try {
      if (!canvasDocId) {
        const doc = await api.canvas.create(token, canvasTitle, canvasContent, canvasDocType);
        setCanvasDocId(doc.document_id);
      } else {
        await api.canvas.update(token, canvasDocId, canvasContent, canvasTitle);
      }
      await loadCanvasDocuments();
      Alert.alert('Guardado', 'Documento guardado correctamente');
    } catch {
      Alert.alert('Error', 'No se pudo guardar');
    }
  };

  // Export functions - works for both chat and canvas
  const exportDocument = async (format: 'txt' | 'doc', content?: string) => {
    setShowExportModal(false);
    const textToExport = content || canvasContent;
    if (!textToExport.trim()) {
      Alert.alert('Error', 'No hay contenido para exportar');
      return;
    }
    try {
      const fileName = `${(canvasTitle || 'JUXA_Export').replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
      let fileUri = '';
      if (format === 'txt') {
        fileUri = `${FileSystem.documentDirectory}${fileName}.txt`;
        await FileSystem.writeAsStringAsync(fileUri, textToExport, { encoding: FileSystem.EncodingType.UTF8 });
      } else {
        const docContent = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}\\f0\\fs24 ${textToExport.replace(/\n/g, '\\par ')}}`;
        fileUri = `${FileSystem.documentDirectory}${fileName}.rtf`;
        await FileSystem.writeAsStringAsync(fileUri, docContent, { encoding: FileSystem.EncodingType.UTF8 });
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
      } else {
        Alert.alert('Exportado', `Documento guardado: ${fileName}`);
      }
    } catch {
      Alert.alert('Error', 'No se pudo exportar');
    }
  };

  // Export chat conversation
  const exportChat = () => {
    const chatText = messages.map(m => `[${m.role === 'user' ? 'TÚ' : 'JUXA'}] ${m.text}`).join('\n\n');
    if (!chatText.trim()) {
      Alert.alert('Error', 'No hay mensajes para exportar');
      return;
    }
    setCanvasTitle('Chat_Export');
    exportDocument('txt', chatText);
  };

  // Onboarding
  const handleOnboardingAnswer = (questionId: string, answerId: string) => {
    setOnboardingAnswers(prev => ({ ...prev, [questionId]: answerId }));
    if (onboardingStep < ONBOARDING_QUESTIONS.length - 1) {
      setOnboardingStep(prev => prev + 1);
    } else {
      completeOnboarding();
    }
  };

  const completeOnboarding = async () => {
    try {
      await api.profile.updatePreferences(token, {
        specialty: onboardingAnswers.specialty,
        experience_years: parseInt(onboardingAnswers.experience || '0'),
        response_style: onboardingAnswers.style,
      });
      await api.auth.updateProfile(token, { legal_profile: onboardingAnswers.profile });
      setUser((prev: any) => ({ ...prev, legal_profile: onboardingAnswers.profile }));
    } catch {}
    setShowOnboarding(false);
  };

  const handleLogout = async () => {
    try { await api.auth.logout(token); } catch {}
    await storage.removeItem('session_token');
    await storage.removeItem('user_data');
    router.replace('/');
  };

  const fmtTime = (ts: string) => new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (ts: string) => new Date(ts).toLocaleDateString('es', { day: '2-digit', month: 'short' });

  if (loading) return <View style={s.loadC}><ActivityIndicator size="large" color="#2563EB" /><Text style={s.loadT}>Cargando JUXA...</Text></View>;

  const modeSlide = modeAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '50%'] });

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity onPress={openSidebar} style={s.hBtn}><Feather name="menu" size={22} color="#FFF" /></TouchableOpacity>
          <View style={s.hCenter}><Text style={s.hTitle}>JUXA AI</Text></View>
          <View style={s.modeToggleContainer}>
            <Animated.View style={[s.modeSlider, { left: modeSlide }]} />
            <TouchableOpacity style={s.modeOption} onPress={() => toggleMode('chat')}>
              <Feather name="message-circle" size={16} color={mode === 'chat' ? '#FFF' : '#71717A'} />
              <Text style={[s.modeLabel, mode === 'chat' && s.modeLabelActive]}>Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.modeOption} onPress={() => toggleMode('canvas')}>
              <Feather name="edit-3" size={16} color={mode === 'canvas' ? '#FFF' : '#71717A'} />
              <Text style={[s.modeLabel, mode === 'canvas' && s.modeLabelActive]}>Canvas</Text>
            </TouchableOpacity>
          </View>
          <View style={s.tokenBadge}><MaterialCommunityIcons name="lightning-bolt" size={12} color="#F59E0B" /><Text style={s.tokenTxt}>{tokenBalance}</Text></View>
          {mode === 'chat' && (
            <TouchableOpacity onPress={exportChat} style={s.hIconBtn}><Feather name="download" size={18} color="#10B981" /></TouchableOpacity>
          )}
          <TouchableOpacity onPress={loadAnalysis} style={s.hIconBtn}><MaterialCommunityIcons name="scale-balance" size={18} color="#2563EB" /></TouchableOpacity>
        </View>

        {mode === 'canvas' ? (
          /* CANVAS MODE */
          <View style={s.canvasContainer}>
            <View style={s.canvasToolbar}>
              <TouchableOpacity style={s.newDocBtn} onPress={() => setShowDocTypeModal(true)}>
                <Feather name="plus" size={14} color="#FFF" /><Text style={s.newDocTxt}>NUEVO</Text>
              </TouchableOpacity>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.docTypesScroll}>
                {DOC_TYPES.map(dt => (
                  <TouchableOpacity key={dt.id} style={[s.docTypeChip, canvasDocType === dt.id && s.docTypeChipActive]} onPress={() => setCanvasDocType(dt.id)}>
                    <Feather name={dt.icon as any} size={12} color={canvasDocType === dt.id ? '#FFF' : '#A1A1AA'} />
                    <Text style={[s.docTypeLabel, canvasDocType === dt.id && s.docTypeLabelActive]}>{dt.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity style={s.toolbarBtn} onPress={handleCanvasAttach}><Feather name="paperclip" size={16} color="#A1A1AA" /></TouchableOpacity>
              <TouchableOpacity style={[s.toolbarBtn, { backgroundColor: '#06B6D420' }]} onPress={() => runSemanticAnalysis(canvasContent)}>
                <Feather name="search" size={16} color="#06B6D4" />
              </TouchableOpacity>
              <TouchableOpacity style={s.toolbarBtn} onPress={() => setShowExportModal(true)}><Feather name="download" size={16} color="#10B981" /></TouchableOpacity>
              <TouchableOpacity style={s.toolbarBtn} onPress={saveCanvas}><Feather name="save" size={16} color="#2563EB" /></TouchableOpacity>
            </View>

            {canvasAttachedFile && (
              <View style={s.canvasAttachBar}>
                <Feather name="file" size={14} color="#2563EB" />
                <Text style={s.canvasAttachName}>{canvasAttachedFile.name}</Text>
                <TouchableOpacity onPress={() => setCanvasAttachedFile(null)}><Feather name="x" size={16} color="#EF4444" /></TouchableOpacity>
              </View>
            )}

            <TextInput style={s.canvasTitle} value={canvasTitle} onChangeText={setCanvasTitle} placeholder="Título del documento..." placeholderTextColor="#52525B" />

            <ScrollView ref={canvasScrollRef} style={s.canvasScroll} keyboardShouldPersistTaps="handled">
              <TextInput
                style={s.canvasInput}
                value={canvasContent}
                onChangeText={setCanvasContent}
                onSelectionChange={handleCanvasSelection}
                placeholder={`Escribe tu documento legal aquí o usa el generador de abajo...

Selecciona cualquier fragmento para:
• Expandir con más detalle
• Simplificar el lenguaje  
• Fundamentar con artículos
• Cambiar tono formal
• Regenerar`}
                placeholderTextColor="#52525B"
                multiline
                textAlignVertical="top"
                scrollEnabled={false}
              />
            </ScrollView>

            {/* Canvas Generator - Input and Button */}
            <View style={s.canvasGenerate}>
              <TextInput 
                style={s.generateInput} 
                placeholder="Escribe qué quieres generar: 'Haz un formato de demanda', 'Redacta un contrato de arrendamiento'..." 
                placeholderTextColor="#71717A" 
                value={canvasGenerateText} 
                onChangeText={setCanvasGenerateText}
                multiline
                data-testid="canvas-prompt-input"
              />
              <TouchableOpacity 
                style={[s.generateBtn, !canvasGenerateText.trim() && s.generateBtnDisabled]} 
                onPress={generateCanvasContent}
                disabled={!canvasGenerateText.trim() || canvasLoading}
                data-testid="canvas-generate-btn"
                testID="canvas-generate-btn"
                activeOpacity={0.7}
              >
                {canvasLoading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <View style={s.generateBtnContent}>
                    <Feather name="zap" size={16} color="#FFF" />
                    <Text style={s.generateBtnText}>CREAR</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {showEditMenu && selectedText.length > 0 && (
              <Animated.View style={[s.editMenu, { opacity: menuAnim, transform: [{ translateY: menuAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
                <Text style={s.editMenuTitle}>EDITAR SELECCIÓN</Text>
                <Text style={s.editMenuPreview} numberOfLines={2}>"{selectedText.substring(0, 80)}..."</Text>
                <View style={s.editActions}>
                  {CANVAS_ACTIONS.map(action => (
                    <TouchableOpacity key={action.id} style={[s.editActionBtn, { borderColor: action.color + '40' }]} onPress={() => executeCanvasAction(action.id)}>
                      <View style={[s.editActionIcon, { backgroundColor: action.color + '20' }]}><Feather name={action.icon as any} size={14} color={action.color} /></View>
                      <Text style={s.editActionLabel}>{action.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={s.editMenuClose} onPress={() => setShowEditMenu(false)}><Text style={s.editMenuCloseTxt}>CERRAR</Text></TouchableOpacity>
              </Animated.View>
            )}
          </View>
        ) : (
          /* CHAT MODE */
          <>
            <ScrollView ref={scrollRef} style={s.msgContainer} contentContainerStyle={[s.msgContent, { paddingBottom: keyboardHeight > 0 ? 20 : 8 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
              {messages.map(msg => (
                <TouchableOpacity 
                  key={msg.message_id} 
                  style={[s.msgRow, msg.role === 'user' ? s.msgUser : s.msgAI]}
                  onLongPress={() => { setSelectedMessage(msg); setShowMessageActions(true); }}
                  activeOpacity={0.8}
                >
                  {msg.role === 'assistant' && <View style={s.avatar}><Text style={s.avatarTxt}>JX</Text></View>}
                  <View style={[s.bubble, msg.role === 'user' ? s.bubbleUser : s.bubbleAI]}>
                    {msg.role === 'assistant' && <View style={s.msgHead}><Text style={s.sender}>JUXA</Text><Text style={s.time}>{fmtTime(msg.timestamp)}</Text></View>}
                    {msg.role === 'user' && <Text style={s.time}>{fmtTime(msg.timestamp)}</Text>}
                    <Text style={s.msgTxt}>{msg.text}</Text>
                    {msg.role === 'assistant' && (
                      <View style={s.msgActions}>
                        <TouchableOpacity style={s.msgActionBtn} onPress={() => copyMessage(msg.text)}>
                          <Feather name="copy" size={14} color="#71717A" /><Text style={s.msgActionTxt}>Copiar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.msgActionBtn} onPress={() => sendToCanvas(msg.text)}>
                          <Feather name="edit-3" size={14} color="#71717A" /><Text style={s.msgActionTxt}>A Canvas</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    {msg.role === 'assistant' && <View style={s.euBannerSmall}><Text style={s.euTxtSmall}>EU AI Act - Validar con profesional</Text></View>}
                  </View>
                </TouchableOpacity>
              ))}
              {sending && <View style={s.typing}><View style={s.avatar}><Text style={s.avatarTxt}>JX</Text></View><ActivityIndicator size="small" color="#2563EB" /><Text style={s.typingTxt}>Analizando...</Text></View>}
            </ScrollView>
            
            {attachedFile && (
              <View style={s.attachBar}>
                <Feather name="file" size={14} color="#2563EB" />
                <Text style={s.attachName} numberOfLines={1}>{attachedFile.name}</Text>
                <TouchableOpacity onPress={() => setAttachedFile(null)}><Feather name="x" size={16} color="#EF4444" /></TouchableOpacity>
              </View>
            )}
            
            <View style={[s.inputBar, { paddingBottom: Platform.OS === 'ios' ? 8 : 8 }]}>
              <TouchableOpacity onPress={handleAttach} style={s.iBtn}><Feather name="paperclip" size={20} color="#A1A1AA" /></TouchableOpacity>
              <TouchableOpacity style={s.iBtn}><Feather name="mic" size={20} color="#A1A1AA" /></TouchableOpacity>
              <TextInput style={s.chatInput} placeholder="Escribe tu consulta legal..." placeholderTextColor="#71717A" value={inputText} onChangeText={setInputText} multiline maxLength={4000} />
              <TouchableOpacity onPress={handleSend} style={[s.sendBtn, inputText.trim() ? s.sendActive : {}]} disabled={sending}>
                <Feather name="send" size={18} color={inputText.trim() ? '#FFF' : '#71717A'} />
              </TouchableOpacity>
            </View>
          </>
        )}

        <Text style={s.disclaimer}>JUXA ES UN ASISTENTE DE IA LEGAL CONFORME AL EU AI ACT - SIEMPRE VALIDA CON UN PROFESIONAL</Text>
      </KeyboardAvoidingView>

      {/* Sidebar */}
      {sidebarOpen && <Animated.View style={[s.overlay, { opacity: overlayAnim }]}><TouchableOpacity style={s.overlayT} onPress={closeSidebar} activeOpacity={1} /></Animated.View>}
      {sidebarOpen && (
        <Animated.View style={[s.sidebar, { transform: [{ translateX: slideAnim }] }]}>
          <SafeAreaView style={s.sideInner} edges={['top']}>
            <View style={s.profSection}>
              <View style={s.profAvatar}><Text style={s.profAvatarTxt}>{user?.name?.charAt(0)?.toUpperCase() || 'U'}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.profName} numberOfLines={1}>{user?.name}</Text>
                <Text style={s.profSub}>{user?.legal_profile || 'Postulante'}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowOnboarding(true)} style={s.editProfileBtn}><Feather name="settings" size={16} color="#71717A" /></TouchableOpacity>
            </View>
            <View style={s.sidebarTabs}>
              <TouchableOpacity style={[s.sidebarTab, sidebarTab === 'chats' && s.sidebarTabActive]} onPress={() => setSidebarTab('chats')}>
                <Feather name="message-circle" size={14} color={sidebarTab === 'chats' ? '#FFF' : '#71717A'} />
                <Text style={[s.sidebarTabTxt, sidebarTab === 'chats' && s.sidebarTabTxtActive]}>Chats</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.sidebarTab, sidebarTab === 'docs' && s.sidebarTabActive]} onPress={() => setSidebarTab('docs')}>
                <Feather name="file-text" size={14} color={sidebarTab === 'docs' ? '#FFF' : '#71717A'} />
                <Text style={[s.sidebarTabTxt, sidebarTab === 'docs' && s.sidebarTabTxtActive]}>Documentos</Text>
              </TouchableOpacity>
            </View>
            {sidebarTab === 'chats' ? (
              <>
                <TouchableOpacity style={s.newBtn} onPress={() => newCon()} activeOpacity={0.8}><Feather name="plus" size={18} color="#FFF" /><Text style={s.newBtnTxt}>NUEVA CONSULTA</Text></TouchableOpacity>
                <ScrollView style={s.histList} showsVerticalScrollIndicator={false}>
                  {consultations.map(c => (
                    <TouchableOpacity key={c.consultation_id} style={[s.histItem, activeCon === c.consultation_id && s.histActive]} onPress={() => { loadCon(token, c.consultation_id); closeSidebar(); }}>
                      <Feather name="message-circle" size={14} color={activeCon === c.consultation_id ? '#2563EB' : '#71717A'} />
                      <View style={{ flex: 1 }}><Text style={[s.histTxt, activeCon === c.consultation_id && { color: '#FFF' }]} numberOfLines={1}>{c.title}</Text><Text style={s.histDate}>{fmtDate(c.created_at)}</Text></View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <TouchableOpacity style={s.newBtn} onPress={() => { setShowDocTypeModal(true); toggleMode('canvas'); }} activeOpacity={0.8}><Feather name="plus" size={18} color="#FFF" /><Text style={s.newBtnTxt}>NUEVO DOCUMENTO</Text></TouchableOpacity>
                <ScrollView style={s.histList} showsVerticalScrollIndicator={false}>
                  {canvasDocuments.length === 0 ? (
                    <View style={s.emptyDocs}><Feather name="file-text" size={32} color="#27272A" /><Text style={s.emptyDocsTxt}>No hay documentos</Text></View>
                  ) : canvasDocuments.map(doc => (
                    <TouchableOpacity key={doc.document_id} style={[s.docItem, canvasDocId === doc.document_id && s.docItemActive]} onPress={() => { loadCanvasDoc(doc); toggleMode('canvas'); }}>
                      <View style={s.docIcon}><Feather name={DOC_TYPES.find(d => d.id === doc.document_type)?.icon as any || 'file'} size={16} color={canvasDocId === doc.document_id ? '#2563EB' : '#71717A'} /></View>
                      <View style={{ flex: 1 }}><Text style={[s.docTitle, canvasDocId === doc.document_id && { color: '#FFF' }]} numberOfLines={1}>{doc.title}</Text><Text style={s.docMeta}>{fmtDate(doc.updated_at)}</Text></View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}
            <View style={s.sideBot}><TouchableOpacity style={s.sideAction} onPress={handleLogout}><Feather name="log-out" size={18} color="#EF4444" /><Text style={s.logoutTxt}>CERRAR SESIÓN</Text></TouchableOpacity></View>
          </SafeAreaView>
        </Animated.View>
      )}

      {/* Message Actions Modal */}
      <Modal visible={showMessageActions} animationType="fade" transparent onRequestClose={() => setShowMessageActions(false)}>
        <TouchableOpacity style={s.actionModalOv} onPress={() => setShowMessageActions(false)} activeOpacity={1}>
          <View style={s.actionModal}>
            <Text style={s.actionModalTitle}>ACCIONES</Text>
            <TouchableOpacity style={s.actionModalBtn} onPress={() => selectedMessage && copyMessage(selectedMessage.text)}>
              <Feather name="copy" size={18} color="#FFF" /><Text style={s.actionModalTxt}>Copiar texto</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.actionModalBtn} onPress={() => selectedMessage && sendToCanvas(selectedMessage.text)}>
              <Feather name="edit-3" size={18} color="#FFF" /><Text style={s.actionModalTxt}>Enviar a Canvas</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.actionModalBtn, { borderTopWidth: 1, borderTopColor: '#27272A' }]} onPress={() => setShowMessageActions(false)}>
              <Text style={[s.actionModalTxt, { color: '#71717A' }]}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Export Modal */}
      <Modal visible={showExportModal} animationType="slide" transparent>
        <View style={s.modalOv}>
          <View style={s.exportModal}>
            <View style={s.exportHeader}><Text style={s.exportTitle}>EXPORTAR DOCUMENTO</Text><TouchableOpacity onPress={() => setShowExportModal(false)}><Feather name="x" size={22} color="#A1A1AA" /></TouchableOpacity></View>
            <Text style={s.exportSub}>Selecciona el formato</Text>
            <View style={s.exportOptions}>
              <TouchableOpacity style={s.exportOption} onPress={() => exportDocument('txt')}>
                <View style={s.exportOptionIcon}><Feather name="file-text" size={24} color="#2563EB" /></View>
                <View style={{ flex: 1 }}><Text style={s.exportOptionLabel}>Texto (.txt)</Text><Text style={s.exportOptionDesc}>Formato simple</Text></View>
              </TouchableOpacity>
              <TouchableOpacity style={s.exportOption} onPress={() => exportDocument('doc')}>
                <View style={[s.exportOptionIcon, { backgroundColor: '#10B98120' }]}><Feather name="file" size={24} color="#10B981" /></View>
                <View style={{ flex: 1 }}><Text style={s.exportOptionLabel}>Word (.rtf)</Text><Text style={s.exportOptionDesc}>Formato enriquecido</Text></View>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Onboarding, Doc Type, Result, Analysis Modals */}
      <Modal visible={showOnboarding} animationType="fade" transparent>
        <View style={s.onboardingOv}>
          <View style={s.onboardingModal}>
            <View style={s.onboardingHeader}><View style={s.onboardingLogo}><Text style={s.onboardingLogoTxt}>JUXA</Text></View><Text style={s.onboardingTitle}>PERSONALIZA TU EXPERIENCIA</Text><Text style={s.onboardingSub}>Responde unas preguntas para optimizar JUXA</Text></View>
            <View style={s.onboardingProgress}>{ONBOARDING_QUESTIONS.map((_, i) => <View key={i} style={[s.progressDot, i <= onboardingStep && s.progressDotActive]} />)}</View>
            <View style={s.onboardingContent}>
              <Text style={s.questionText}>{ONBOARDING_QUESTIONS[onboardingStep]?.question}</Text>
              <ScrollView style={s.optionsScroll} showsVerticalScrollIndicator={false}>
                {ONBOARDING_QUESTIONS[onboardingStep]?.options.map(opt => (
                  <TouchableOpacity key={opt.id} style={[s.optionBtn, onboardingAnswers[ONBOARDING_QUESTIONS[onboardingStep].id] === opt.id && s.optionBtnActive]} onPress={() => handleOnboardingAnswer(ONBOARDING_QUESTIONS[onboardingStep].id, opt.id)}>
                    <View style={[s.optionIcon, onboardingAnswers[ONBOARDING_QUESTIONS[onboardingStep].id] === opt.id && s.optionIconActive]}><Feather name={opt.icon as any} size={18} color={onboardingAnswers[ONBOARDING_QUESTIONS[onboardingStep].id] === opt.id ? '#FFF' : '#71717A'} /></View>
                    <Text style={[s.optionLabel, onboardingAnswers[ONBOARDING_QUESTIONS[onboardingStep].id] === opt.id && s.optionLabelActive]}>{opt.label}</Text>
                    {onboardingAnswers[ONBOARDING_QUESTIONS[onboardingStep].id] === opt.id && <Feather name="check-circle" size={20} color="#2563EB" />}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            {onboardingStep > 0 && <TouchableOpacity style={s.backBtn} onPress={() => setOnboardingStep(prev => prev - 1)}><Feather name="arrow-left" size={16} color="#71717A" /><Text style={s.backBtnTxt}>Anterior</Text></TouchableOpacity>}
            <TouchableOpacity style={s.skipBtn} onPress={() => setShowOnboarding(false)}><Text style={s.skipBtnTxt}>Omitir por ahora</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showDocTypeModal} animationType="slide" transparent onRequestClose={() => setShowDocTypeModal(false)}>
        <View style={s.modalOv}>
          <View style={s.docTypeModal}>
            <View style={s.docTypeHeader}><Text style={s.docTypeTitle}>CREAR DOCUMENTO</Text><TouchableOpacity onPress={() => setShowDocTypeModal(false)}><Feather name="x" size={22} color="#A1A1AA" /></TouchableOpacity></View>
            <Text style={s.docTypeSubtitle}>Selecciona el tipo de documento</Text>
            <View style={s.docTypeGrid}>{DOC_TYPES.map(dt => (<TouchableOpacity key={dt.id} style={s.docTypeCard} onPress={() => createNewCanvas(dt.id)}><View style={s.docTypeCardIcon}><Feather name={dt.icon as any} size={24} color="#2563EB" /></View><Text style={s.docTypeCardLabel}>{dt.label}</Text></TouchableOpacity>))}</View>
          </View>
        </View>
      </Modal>

      <Modal visible={showResultModal} animationType="slide" transparent onRequestClose={() => setShowResultModal(false)}>
        <View style={s.modalOv}>
          <View style={s.resultModal}>
            <View style={s.resultHeader}><View><Text style={s.resultTitle}>RESULTADO DE IA</Text><View style={s.euBannerModal}><Feather name="info" size={10} color="#F59E0B" /><Text style={s.euTxtModal}>EU AI ACT</Text></View></View><TouchableOpacity onPress={() => setShowResultModal(false)}><Feather name="x" size={22} color="#A1A1AA" /></TouchableOpacity></View>
            <ScrollView style={s.resultContent}><Text style={s.resultTxt}>{aiResult}</Text></ScrollView>
            <View style={s.resultActions}>
              <TouchableOpacity style={s.copyBtn} onPress={() => { Clipboard.setString(aiResult); Alert.alert('Copiado'); }}><Feather name="copy" size={16} color="#A1A1AA" /><Text style={s.copyTxt}>COPIAR</Text></TouchableOpacity>
              <TouchableOpacity style={s.applyBtn} onPress={applyAiResult}><Feather name="check" size={16} color="#FFF" /><Text style={s.applyTxt}>APLICAR</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showAnalysis} animationType="slide" transparent onRequestClose={() => setShowAnalysis(false)}>
        <View style={s.modalOv}>
          <View style={s.analPanel}>
            <View style={s.analHead}><Text style={s.analTitle}>ANÁLISIS SEMÁNTICO</Text><TouchableOpacity onPress={() => setShowAnalysis(false)}><Feather name="x" size={22} color="#A1A1AA" /></TouchableOpacity></View>
            {analysisLoading ? <View style={s.analLoad}><ActivityIndicator size="large" color="#2563EB" /><Text style={s.procTxt}>ANALIZANDO...</Text></View> : analysis ? (
              <ScrollView style={{ padding: 20 }}>
                {analysis.context_summary && <View style={s.analSec}><Text style={s.secTitle}>FUNDAMENTACIÓN</Text><Text style={s.summTxt}>{analysis.context_summary}</Text></View>}
              </ScrollView>
            ) : <View style={s.analLoad}><Text style={s.procTxt}>Sin datos</Text></View>}
          </View>
        </View>
      </Modal>

      {/* Semantic Analysis Full Modal */}
      <Modal visible={showSemanticModal} animationType="slide" transparent onRequestClose={() => setShowSemanticModal(false)}>
        <View style={s.modalOv}>
          <View style={s.semanticModal}>
            <View style={s.semanticHeader}>
              <View>
                <Text style={s.semanticTitle}>ANÁLISIS SEMÁNTICO LEGAL</Text>
                <Text style={s.semanticSubtitle}>EU AI Act • Requiere validación profesional</Text>
              </View>
              <TouchableOpacity onPress={() => setShowSemanticModal(false)}>
                <Feather name="x" size={22} color="#A1A1AA" />
              </TouchableOpacity>
            </View>
            
            {semanticLoading ? (
              <View style={s.semanticLoading}>
                <ActivityIndicator size="large" color="#06B6D4" />
                <Text style={s.semanticLoadTxt}>Analizando con IA...</Text>
                <Text style={s.semanticLoadSub}>Identificando artículos, jurisprudencias y riesgos</Text>
              </View>
            ) : semanticResult ? (
              <ScrollView style={s.semanticContent} showsVerticalScrollIndicator={false}>
                {/* Resumen */}
                {semanticResult.resumen && (
                  <View style={s.semanticSection}>
                    <Text style={s.semanticSectionTitle}>RESUMEN EJECUTIVO</Text>
                    <Text style={s.semanticText}>{semanticResult.resumen}</Text>
                  </View>
                )}

                {/* Nivel de Riesgo */}
                {semanticResult.nivel_riesgo && (
                  <View style={s.riskBadgeContainer}>
                    <View style={[s.riskBadge, 
                      semanticResult.nivel_riesgo === 'bajo' && s.riskLow,
                      semanticResult.nivel_riesgo === 'medio' && s.riskMedium,
                      semanticResult.nivel_riesgo === 'alto' && s.riskHigh,
                      semanticResult.nivel_riesgo === 'crítico' && s.riskCritical
                    ]}>
                      <Feather name="alert-triangle" size={12} color="#FFF" />
                      <Text style={s.riskText}>RIESGO: {semanticResult.nivel_riesgo.toUpperCase()}</Text>
                    </View>
                  </View>
                )}

                {/* Áreas de Derecho */}
                {semanticResult.areas_derecho?.length > 0 && (
                  <View style={s.semanticSection}>
                    <Text style={s.semanticSectionTitle}>ÁREAS DE DERECHO</Text>
                    <View style={s.tagsContainer}>
                      {semanticResult.areas_derecho.map((area: string, i: number) => (
                        <View key={i} style={s.areaTag}>
                          <Text style={s.areaTagText}>{area}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Artículos Aplicables */}
                {semanticResult.articulos_aplicables?.length > 0 && (
                  <View style={s.semanticSection}>
                    <Text style={s.semanticSectionTitle}>ARTÍCULOS APLICABLES</Text>
                    {semanticResult.articulos_aplicables.map((art: any, i: number) => (
                      <View key={i} style={s.articleCard}>
                        <View style={s.articleHeader}>
                          <Text style={s.articleNum}>{art.numero}</Text>
                          <View style={[s.relevanceBadge, art.relevancia === 'alta' && s.relevanceHigh]}>
                            <Text style={s.relevanceText}>{art.relevancia?.toUpperCase() || 'MEDIA'}</Text>
                          </View>
                        </View>
                        <Text style={s.articleLaw}>{art.ley}</Text>
                        {art.explicacion && <Text style={s.articleExpl}>{art.explicacion}</Text>}
                      </View>
                    ))}
                  </View>
                )}

                {/* Fortalezas y Debilidades */}
                {(semanticResult.fortalezas?.length > 0 || semanticResult.debilidades?.length > 0) && (
                  <View style={s.semanticSection}>
                    {semanticResult.fortalezas?.length > 0 && (
                      <>
                        <Text style={s.semanticSectionTitle}>FORTALEZAS</Text>
                        {semanticResult.fortalezas.map((f: string, i: number) => (
                          <View key={i} style={s.strengthItem}>
                            <Feather name="check-circle" size={14} color="#10B981" />
                            <Text style={s.strengthText}>{f}</Text>
                          </View>
                        ))}
                      </>
                    )}
                    {semanticResult.debilidades?.length > 0 && (
                      <>
                        <Text style={[s.semanticSectionTitle, { marginTop: 12 }]}>DEBILIDADES</Text>
                        {semanticResult.debilidades.map((d: string, i: number) => (
                          <View key={i} style={s.weaknessItem}>
                            <Feather name="alert-circle" size={14} color="#EF4444" />
                            <Text style={s.weaknessText}>{d}</Text>
                          </View>
                        ))}
                      </>
                    )}
                  </View>
                )}

                {/* Estrategia */}
                {semanticResult.estrategia_sugerida && (
                  <View style={s.semanticSection}>
                    <Text style={s.semanticSectionTitle}>ESTRATEGIA SUGERIDA</Text>
                    <View style={s.strategyBox}>
                      <Feather name="target" size={16} color="#F59E0B" />
                      <Text style={s.strategyText}>{semanticResult.estrategia_sugerida}</Text>
                    </View>
                  </View>
                )}

                {/* Advertencias */}
                {semanticResult.advertencias?.length > 0 && (
                  <View style={s.semanticSection}>
                    <Text style={s.semanticSectionTitle}>ADVERTENCIAS</Text>
                    {semanticResult.advertencias.map((w: string, i: number) => (
                      <View key={i} style={s.warningItem}>
                        <Feather name="alert-triangle" size={14} color="#F59E0B" />
                        <Text style={s.warningText}>{w}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={s.euFooter}>
                  <Feather name="info" size={12} color="#F59E0B" />
                  <Text style={s.euFooterText}>Esta respuesta requiere validación de un abogado colegiado</Text>
                </View>
              </ScrollView>
            ) : (
              <View style={s.semanticLoading}>
                <Text style={s.semanticLoadTxt}>No hay resultados</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {canvasLoading && <View style={s.loadingOverlay}><View style={s.loadingBox}><ActivityIndicator size="large" color="#2563EB" /><Text style={s.loadingTxt}>Procesando...</Text></View></View>}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadC: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', gap: 16 },
  loadT: { color: '#A1A1AA', fontSize: 14 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#18181B', backgroundColor: '#09090B', gap: 8 },
  hBtn: { padding: 8 },
  hCenter: { flex: 1 },
  hTitle: { color: '#FFF', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  hIconBtn: { padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#27272A' },
  tokenBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#18181B', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  tokenTxt: { color: '#F59E0B', fontSize: 11, fontWeight: '700' },
  modeToggleContainer: { flexDirection: 'row', backgroundColor: '#18181B', borderRadius: 10, padding: 3, position: 'relative', overflow: 'hidden' },
  modeSlider: { position: 'absolute', width: '50%', height: '100%', backgroundColor: '#2563EB', borderRadius: 8, top: 3 },
  modeOption: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, zIndex: 1, width: '50%', justifyContent: 'center' },
  modeLabel: { color: '#71717A', fontSize: 11, fontWeight: '600' },
  modeLabelActive: { color: '#FFF' },
  // Chat
  msgContainer: { flex: 1 },
  msgContent: { padding: 16, paddingBottom: 8 },
  msgRow: { flexDirection: 'row', marginBottom: 14, maxWidth: '90%' },
  msgUser: { alignSelf: 'flex-end' },
  msgAI: { alignSelf: 'flex-start' },
  avatar: { width: 28, height: 28, borderRadius: 6, backgroundColor: '#18181B', borderWidth: 1, borderColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginRight: 8, marginTop: 4 },
  avatarTxt: { color: '#2563EB', fontWeight: '800', fontSize: 9 },
  bubble: { borderRadius: 14, padding: 12, flex: 1 },
  bubbleUser: { backgroundColor: '#18181B', borderWidth: 1, borderColor: '#27272A', borderTopRightRadius: 4 },
  bubbleAI: { backgroundColor: '#0C1829', borderWidth: 1, borderColor: '#1E3A5F', borderTopLeftRadius: 4 },
  msgHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  sender: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  time: { color: '#71717A', fontSize: 10 },
  msgTxt: { color: '#FFF', fontSize: 14, lineHeight: 20 },
  msgActions: { flexDirection: 'row', marginTop: 10, gap: 12 },
  msgActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  msgActionTxt: { color: '#71717A', fontSize: 11 },
  euBannerSmall: { marginTop: 6, paddingVertical: 2 },
  euTxtSmall: { color: '#52525B', fontSize: 9, fontStyle: 'italic' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  typingTxt: { color: '#71717A', fontSize: 12 },
  attachBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: '#09090B', borderTopWidth: 1, borderTopColor: '#27272A' },
  attachName: { color: '#A1A1AA', fontSize: 12, flex: 1 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#09090B', borderTopWidth: 1, borderTopColor: '#18181B', gap: 4 },
  iBtn: { padding: 8 },
  chatInput: { flex: 1, backgroundColor: '#18181B', borderRadius: 18, borderWidth: 1, borderColor: '#27272A', color: '#FFF', fontSize: 14, paddingHorizontal: 14, paddingVertical: 8, maxHeight: 80 },
  sendBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#27272A', justifyContent: 'center', alignItems: 'center' },
  sendActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  disclaimer: { color: '#52525B', fontSize: 8, textAlign: 'center', paddingVertical: 4, letterSpacing: 0.3 },
  // Canvas
  canvasContainer: { flex: 1 },
  canvasToolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#18181B', gap: 6 },
  newDocBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#2563EB', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  newDocTxt: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  docTypesScroll: { flex: 1 },
  docTypeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#18181B', marginRight: 6 },
  docTypeChipActive: { backgroundColor: '#2563EB' },
  docTypeLabel: { color: '#A1A1AA', fontSize: 11 },
  docTypeLabelActive: { color: '#FFF' },
  toolbarBtn: { padding: 8 },
  canvasAttachBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: '#18181B', borderBottomWidth: 1, borderBottomColor: '#27272A' },
  canvasAttachName: { color: '#A1A1AA', fontSize: 12, flex: 1 },
  canvasTitle: { color: '#FFF', fontSize: 18, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  canvasScroll: { flex: 1 },
  canvasInput: { color: '#FFF', fontSize: 14, lineHeight: 22, padding: 16, minHeight: 250, textAlignVertical: 'top' },
  canvasGenerate: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#18181B', gap: 8, backgroundColor: '#09090B' },
  generateInput: { flex: 1, backgroundColor: '#18181B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A', color: '#FFF', fontSize: 13, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 80 },
  generateBtn: { minWidth: 80, height: 44, borderRadius: 10, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  generateBtnDisabled: { backgroundColor: '#27272A' },
  generateBtnContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  generateBtnText: { color: '#FFF', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  editMenu: { position: 'absolute', bottom: 100, left: 12, right: 12, backgroundColor: '#09090B', borderRadius: 16, borderWidth: 1, borderColor: '#27272A', padding: 16, elevation: 10 },
  editMenuTitle: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 6 },
  editMenuPreview: { color: '#71717A', fontSize: 12, fontStyle: 'italic', marginBottom: 14 },
  editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, backgroundColor: '#18181B', borderWidth: 1, width: '48%' },
  editActionIcon: { width: 28, height: 28, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  editActionLabel: { color: '#FFF', fontSize: 11, fontWeight: '600', flex: 1 },
  editMenuClose: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  editMenuCloseTxt: { color: '#71717A', fontSize: 11, fontWeight: '600' },
  // Sidebar
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 40 },
  overlayT: { flex: 1 },
  sidebar: { position: 'absolute', top: 0, left: 0, bottom: 0, width: SIDEBAR_W, backgroundColor: '#09090B', borderRightWidth: 1, borderRightColor: '#27272A', zIndex: 50 },
  sideInner: { flex: 1 },
  profSection: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#18181B', gap: 10 },
  profAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center' },
  profAvatarTxt: { color: '#FFF', fontWeight: '700', fontSize: 16 },
  profName: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  profSub: { color: '#71717A', fontSize: 11 },
  editProfileBtn: { padding: 8 },
  sidebarTabs: { flexDirection: 'row', marginHorizontal: 16, marginVertical: 12, backgroundColor: '#18181B', borderRadius: 8, padding: 2 },
  sidebarTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 6 },
  sidebarTabActive: { backgroundColor: '#27272A' },
  sidebarTabTxt: { color: '#71717A', fontSize: 11, fontWeight: '600' },
  sidebarTabTxtActive: { color: '#FFF' },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginBottom: 12, backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 12 },
  newBtnTxt: { color: '#FFF', fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  histList: { flex: 1, paddingHorizontal: 10 },
  histItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 8, marginBottom: 2 },
  histActive: { backgroundColor: '#18181B' },
  histTxt: { color: '#A1A1AA', fontSize: 13 },
  histDate: { color: '#52525B', fontSize: 10, marginTop: 2 },
  emptyDocs: { alignItems: 'center', paddingVertical: 40 },
  emptyDocsTxt: { color: '#52525B', fontSize: 14, marginTop: 12 },
  docItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 8, marginBottom: 2 },
  docItemActive: { backgroundColor: '#18181B' },
  docIcon: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#18181B', justifyContent: 'center', alignItems: 'center' },
  docTitle: { color: '#A1A1AA', fontSize: 13, fontWeight: '600' },
  docMeta: { color: '#52525B', fontSize: 10, marginTop: 2 },
  sideBot: { borderTopWidth: 1, borderTopColor: '#18181B', padding: 16 },
  sideAction: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  logoutTxt: { color: '#EF4444', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  // Action Modal
  actionModalOv: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 40 },
  actionModal: { backgroundColor: '#09090B', borderRadius: 16, width: '100%', maxWidth: 300, borderWidth: 1, borderColor: '#27272A', overflow: 'hidden' },
  actionModalTitle: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1, padding: 16, borderBottomWidth: 1, borderBottomColor: '#27272A' },
  actionModalBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  actionModalTxt: { color: '#FFF', fontSize: 14 },
  // Modals
  modalOv: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  exportModal: { backgroundColor: '#09090B', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: '#27272A', padding: 20 },
  exportHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  exportTitle: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  exportSub: { color: '#71717A', fontSize: 12, marginBottom: 20 },
  exportOptions: { gap: 12 },
  exportOption: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 12, backgroundColor: '#18181B', borderWidth: 1, borderColor: '#27272A' },
  exportOptionIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#2563EB20', justifyContent: 'center', alignItems: 'center' },
  exportOptionLabel: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  exportOptionDesc: { color: '#71717A', fontSize: 11 },
  onboardingOv: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  onboardingModal: { backgroundColor: '#09090B', borderRadius: 20, width: '100%', maxWidth: 400, maxHeight: '90%', borderWidth: 1, borderColor: '#27272A' },
  onboardingHeader: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  onboardingLogo: { backgroundColor: '#2563EB', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, marginBottom: 16 },
  onboardingLogoTxt: { color: '#FFF', fontSize: 18, fontWeight: '800', letterSpacing: 2 },
  onboardingTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  onboardingSub: { color: '#71717A', fontSize: 12, textAlign: 'center', marginTop: 6 },
  onboardingProgress: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  progressDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#27272A' },
  progressDotActive: { backgroundColor: '#2563EB' },
  onboardingContent: { padding: 20 },
  questionText: { color: '#FFF', fontSize: 16, fontWeight: '600', marginBottom: 16, textAlign: 'center' },
  optionsScroll: { maxHeight: 300 },
  optionBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 10, backgroundColor: '#18181B', marginBottom: 8, borderWidth: 1, borderColor: '#27272A' },
  optionBtnActive: { borderColor: '#2563EB', backgroundColor: '#2563EB15' },
  optionIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#27272A', justifyContent: 'center', alignItems: 'center' },
  optionIconActive: { backgroundColor: '#2563EB' },
  optionLabel: { flex: 1, color: '#A1A1AA', fontSize: 14 },
  optionLabelActive: { color: '#FFF' },
  backBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, marginHorizontal: 20 },
  backBtnTxt: { color: '#71717A', fontSize: 12 },
  skipBtn: { alignItems: 'center', paddingVertical: 16, borderTopWidth: 1, borderTopColor: '#18181B' },
  skipBtnTxt: { color: '#52525B', fontSize: 12 },
  docTypeModal: { backgroundColor: '#09090B', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: '#27272A', padding: 20 },
  docTypeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  docTypeTitle: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  docTypeSubtitle: { color: '#71717A', fontSize: 12, marginBottom: 20 },
  docTypeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  docTypeCard: { width: '30%', backgroundColor: '#18181B', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#27272A' },
  docTypeCardIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#2563EB20', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  docTypeCardLabel: { color: '#FFF', fontSize: 11, fontWeight: '600' },
  resultModal: { backgroundColor: '#09090B', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: '#27272A', maxHeight: '85%' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 16, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  resultTitle: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  euBannerModal: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F59E0B15', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  euTxtModal: { color: '#F59E0B', fontSize: 9, fontWeight: '600', letterSpacing: 0.5 },
  resultContent: { padding: 16, maxHeight: 400 },
  resultTxt: { color: '#FFF', fontSize: 14, lineHeight: 22 },
  resultActions: { flexDirection: 'row', padding: 16, borderTopWidth: 1, borderTopColor: '#18181B', gap: 10 },
  copyBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 10, backgroundColor: '#18181B', borderWidth: 1, borderColor: '#27272A' },
  copyTxt: { color: '#A1A1AA', fontSize: 12, fontWeight: '700' },
  applyBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 10, backgroundColor: '#2563EB' },
  applyTxt: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  analPanel: { backgroundColor: '#09090B', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: '#27272A', maxHeight: '80%', minHeight: 250 },
  analHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  analTitle: { color: '#2563EB', fontSize: 13, fontWeight: '800', letterSpacing: 2 },
  analLoad: { padding: 40, alignItems: 'center', gap: 16 },
  procTxt: { color: '#71717A', fontSize: 12, letterSpacing: 1, fontWeight: '600' },
  analSec: { marginBottom: 18 },
  secTitle: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 6 },
  summTxt: { color: '#FFF', fontSize: 13, lineHeight: 20, backgroundColor: '#18181B', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#27272A' },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  loadingBox: { backgroundColor: '#09090B', borderRadius: 16, padding: 30, alignItems: 'center', borderWidth: 1, borderColor: '#27272A' },
  loadingTxt: { color: '#FFF', fontSize: 14, fontWeight: '700', marginTop: 16 },
  // Semantic Analysis Modal
  semanticModal: { backgroundColor: '#09090B', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', borderWidth: 1, borderColor: '#27272A' },
  semanticHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 16, borderBottomWidth: 1, borderBottomColor: '#18181B' },
  semanticTitle: { color: '#06B6D4', fontSize: 14, fontWeight: '800', letterSpacing: 1 },
  semanticSubtitle: { color: '#71717A', fontSize: 10, marginTop: 4 },
  semanticLoading: { padding: 60, alignItems: 'center', gap: 12 },
  semanticLoadTxt: { color: '#FFF', fontSize: 14, fontWeight: '600', marginTop: 8 },
  semanticLoadSub: { color: '#71717A', fontSize: 12 },
  semanticContent: { padding: 16 },
  semanticSection: { marginBottom: 20 },
  semanticSectionTitle: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  semanticText: { color: '#FFF', fontSize: 13, lineHeight: 20 },
  riskBadgeContainer: { marginBottom: 16 },
  riskBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  riskLow: { backgroundColor: '#10B98130' },
  riskMedium: { backgroundColor: '#F59E0B30' },
  riskHigh: { backgroundColor: '#EF444430' },
  riskCritical: { backgroundColor: '#DC262630' },
  riskText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  areaTag: { backgroundColor: '#18181B', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: '#27272A' },
  areaTagText: { color: '#A1A1AA', fontSize: 11, fontWeight: '600' },
  articleCard: { backgroundColor: '#18181B', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#27272A' },
  articleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  articleNum: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
  relevanceBadge: { backgroundColor: '#27272A', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  relevanceHigh: { backgroundColor: '#2563EB30' },
  relevanceText: { color: '#A1A1AA', fontSize: 9, fontWeight: '600' },
  articleLaw: { color: '#FFF', fontSize: 12, fontWeight: '600', marginBottom: 4 },
  articleExpl: { color: '#A1A1AA', fontSize: 11, lineHeight: 16 },
  strengthItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  strengthText: { color: '#10B981', fontSize: 12, flex: 1 },
  weaknessItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  weaknessText: { color: '#EF4444', fontSize: 12, flex: 1 },
  strategyBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#F59E0B15', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#F59E0B30' },
  strategyText: { color: '#FFF', fontSize: 13, flex: 1, lineHeight: 20 },
  warningItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8, backgroundColor: '#F59E0B10', borderRadius: 8, padding: 10 },
  warningText: { color: '#F59E0B', fontSize: 12, flex: 1 },
  euFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 20, padding: 12, backgroundColor: '#18181B', borderRadius: 8, borderWidth: 1, borderColor: '#27272A' },
  euFooterText: { color: '#71717A', fontSize: 11, flex: 1 },
});
