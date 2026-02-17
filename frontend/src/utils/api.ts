const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

export const api = {
  async request(endpoint: string, options: RequestInit = {}, token?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BACKEND_URL}/api${endpoint}`, { ...options, headers });
    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Error' }));
      throw new Error(err.detail || `Error ${response.status}`);
    }
    return response.json();
  },
  auth: {
    register: (name: string, email: string, password: string) => api.request('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
    login: (email: string, password: string) => api.request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    googleSession: (sid: string) => api.request('/auth/google-session', { method: 'POST', body: JSON.stringify({ session_id: sid }) }),
    me: (t: string) => api.request('/auth/me', {}, t),
    logout: (t: string) => api.request('/auth/logout', { method: 'POST' }, t),
    updateProfile: (t: string, data: any) => api.request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }, t),
  },
  consultations: {
    list: (t: string) => api.request('/consultations', {}, t),
    create: (t: string, title?: string) => api.request('/consultations', { method: 'POST', body: JSON.stringify({ title: title || 'Nueva Consulta' }) }, t),
    delete: (t: string, id: string) => api.request(`/consultations/${id}`, { method: 'DELETE' }, t),
  },
  messages: {
    list: (t: string, cid: string) => api.request(`/consultations/${cid}/messages`, {}, t),
    send: (t: string, cid: string, text: string, aName?: string, aData?: string) =>
      api.request(`/consultations/${cid}/messages`, { method: 'POST', body: JSON.stringify({ text, attachment_name: aName, attachment_data: aData }) }, t),
  },
  analysis: { 
    get: (t: string, cid: string) => api.request(`/analysis/${cid}`, {}, t),
    semantic: (t: string, text: string, analysisType?: string) => 
      api.request('/semantic/analyze', { method: 'POST', body: JSON.stringify({ text, analysis_type: analysisType || 'full' }) }, t),
  },
  // Canvas - Modo Escritura tipo GPT
  canvas: {
    create: (t: string, title: string, content?: string, docType?: string) =>
      api.request('/canvas/create', { method: 'POST', body: JSON.stringify({ title, content: content || '', document_type: docType || 'general' }) }, t),
    list: (t: string) => api.request('/canvas/documents', {}, t),
    get: (t: string, docId: string) => api.request(`/canvas/${docId}`, {}, t),
    update: (t: string, docId: string, content: string, title?: string) =>
      api.request(`/canvas/${docId}`, { method: 'PUT', body: JSON.stringify({ content, title }) }, t),
    generate: (t: string, docType: string, prompt: string, context?: string) =>
      api.request('/canvas/generate', { method: 'POST', body: JSON.stringify({ document_type: docType, prompt, context: context || '' }) }, t),
    edit: (t: string, docId: string, selStart: number, selEnd: number, action: string, selectedText: string, context?: string) =>
      api.request('/canvas/edit', { method: 'POST', body: JSON.stringify({ 
        document_id: docId, 
        selection_start: selStart, 
        selection_end: selEnd, 
        action, 
        selected_text: selectedText,
        context 
      }) }, t),
  },
  // Búsqueda Legal (Scraping SCJN + Orden Jurídico)
  legal: {
    search: (t: string, query: string, source?: string, limit?: number) =>
      api.request('/legal/search', { method: 'POST', body: JSON.stringify({ query, source: source || 'all', limit: limit || 10 }) }, t),
  },
  // JUXA Personalizados (antes Gems)
  juxaCustom: {
    list: (t: string) => api.request('/juxa-custom', {}, t),
    create: (t: string, data: { name: string, description: string, specialty: string, system_prompt: string, icon?: string, color?: string, is_public?: boolean }) =>
      api.request('/juxa-custom/create', { method: 'POST', body: JSON.stringify(data) }, t),
    chat: (t: string, juxaId: string, message: string) =>
      api.request(`/juxa-custom/${juxaId}/chat`, { method: 'POST', body: JSON.stringify({ message }) }, t),
  },
  // Perfil y Preferencias
  profile: {
    getPreferences: (t: string) => api.request('/profile/preferences', {}, t),
    updatePreferences: (t: string, data: { specialty?: string, experience_years?: number, practice_areas?: string[], response_style?: string, preferred_sources?: string[] }) =>
      api.request('/profile/preferences', { method: 'PUT', body: JSON.stringify(data) }, t),
  },
  writing: {
    analyze: (t: string, prompt: string) =>
      api.request('/writing/analyze', { method: 'POST', body: JSON.stringify({ prompt }) }, t),
    chat: (t: string, prompt: string) =>
      api.request('/writing/chat', { method: 'POST', body: JSON.stringify({ prompt }) }, t),
    export: (t: string, content: string, format: string) =>
      api.request('/writing/export', { method: 'POST', body: JSON.stringify({ content, format }) }, t),
  },
  tools: {
    analyze: (t: string, toolId: string, prompt: string) =>
      api.request('/tools/analyze', { method: 'POST', body: JSON.stringify({ tool_id: toolId, prompt }) }, t),
  },
  agents: {
    list: (t: string) => api.request('/agents', {}, t),
    chat: (t: string, agentId: string, message: string) =>
      api.request('/agents/chat', { method: 'POST', body: JSON.stringify({ agent_id: agentId, message }) }, t),
    create: (t: string, data: any) =>
      api.request('/agents/create', { method: 'POST', body: JSON.stringify(data) }, t),
  },
  gems: {
    list: (t: string) => api.request('/gems', {}, t),
    chat: (t: string, gemId: string, text: string) =>
      api.request('/gems/chat', { method: 'POST', body: JSON.stringify({ gem_id: gemId, text }) }, t),
  },
  ocr: {
    scanCedula: (t: string, imageBase64: string) =>
      api.request('/ocr/scan-cedula', { method: 'POST', body: JSON.stringify({ image_base64: imageBase64 }) }, t),
  },
  academy: {
    videos: (t: string) => api.request('/academy/videos', {}, t),
    like: (t: string, vid: string) => api.request(`/academy/videos/${vid}/like`, { method: 'POST' }, t),
  },
  referrals: { stats: (t: string) => api.request('/referrals/stats', {}, t) },
  tokens: {
    balance: (t: string) => api.request('/tokens/balance', {}, t),
    predict: (t: string, action: string) => api.request(`/tokens/predict?action=${action}`, {}, t),
  },
  subscriptions: {
    plans: () => api.request('/subscriptions/plans'),
    checkout: (t: string, planId: string, originUrl: string) =>
      api.request('/subscriptions/checkout', { method: 'POST', body: JSON.stringify({ plan_id: planId, origin_url: originUrl }) }, t),
    status: (t: string, sid: string) => api.request(`/subscriptions/status/${sid}`, {}, t),
  },
  creator: {
    dashboard: (t: string) => api.request('/creator/dashboard', {}, t),
    become: (t: string) => api.request('/creator/become', { method: 'POST' }, t),
  },
  rankings: { get: (t: string) => api.request('/rankings', {}, t) },
  upload: (t: string, file: any) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch(`${BACKEND_URL}/api/upload`, { method: 'POST', headers: { 'Authorization': `Bearer ${t}` }, body: fd }).then(r => r.json());
  },
};
