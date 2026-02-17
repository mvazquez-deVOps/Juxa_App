# JUXA OS Jurídico - Product Requirements Document

## Original Problem Statement
Sistema operativo legal móvil profesional ("JUXA OS Jurídico") con:
- Modo Canvas editable tipo GPT
- Chat con IA + Reglas EU AI Act + CPEUM + LFPDPPP
- JUXA Personalizados
- Búsqueda Legal en fuentes mexicanas
- Onboarding personalizado
- Historial de documentos
- Exportación a TXT/Word
- Análisis Semántico de textos legales

## What's Been Implemented

### ✅ 2025-02-15 - Corrección Canvas y UI Mejorada

#### Canvas Generación Corregida
- **Problema resuelto**: El modo Canvas ahora genera contenido correctamente
- Botón "CREAR" visible con icono de rayo + texto
- Placeholder mejorado: "Escribe qué quieres generar: 'Haz un formato de demanda'..."
- Feedback visual: Alert de confirmación con tokens usados
- El contenido se añade al documento existente o reemplaza si está vacío

#### Análisis Semántico Completo
- **Nuevo endpoint**: `/api/semantic/analyze`
- Análisis estructurado con:
  - Resumen ejecutivo
  - Artículos aplicables con relevancia
  - Jurisprudencias sugeridas
  - Nivel de riesgo (bajo/medio/alto/crítico)
  - Áreas de derecho identificadas
  - Fortalezas y debilidades
  - Estrategia sugerida
  - Advertencias legales
- Modal de UI detallado con cards para cada sección
- Costo: 20 tokens por análisis

#### Acciones de Canvas Mejoradas
- Nueva acción "Análisis" en menú flotante de selección
- 6 acciones disponibles: Expandir, Simplificar, Fundamentar, Tono Formal, Regenerar, Análisis
- Botón de análisis semántico en toolbar del Canvas

#### Botones de Acción en Chat
- Botón "Copiar" en mensajes de IA
- Botón "A Canvas" para enviar contenido al modo escritura
- Integración fluida Chat ↔ Canvas

### ✅ 2024-02-14 - Release Inicial

#### Toggle de Modo Mejorado
- Toggle visible con labels "Chat" / "Canvas"
- Slider animado azul indica modo activo
- Cambio instantáneo entre modos

#### Onboarding Personalizado
- Modal de bienvenida "PERSONALIZA TU EXPERIENCIA"
- 4 preguntas:
  1. Perfil profesional (Postulante, Estudiante, Juez, Notario, Corporativo)
  2. Especialidad (Civil, Penal, Laboral, Fiscal, Mercantil, Familiar, Amparo, Admin)
  3. Años de experiencia (0-1, 1-3, 4-7, 8-15, 15+)
  4. Estilo de respuestas (Técnico, Didáctico, Formal)
- Indicador de progreso visual
- Botón "Anterior" y "Omitir por ahora"
- Guarda preferencias en `/api/profile/preferences`

#### Historial de Documentos Canvas
- Sidebar con tabs: "Chats" / "Documentos"
- Lista de documentos con:
  - Icono según tipo de documento
  - Título y tipo
  - Fecha de última modificación
- Estado vacío con mensaje de invitación
- Cargar documentos existentes

#### Exportación de Documentos
- Modal de exportación
- Formatos disponibles:
  - Texto (.txt) - Formato simple
  - Word (.rtf) - Formato enriquecido
- Usa expo-file-system y expo-sharing
- Compatible con iOS y Android

#### Modo Canvas Completo
- Toolbar con:
  - Botón "+ NUEVO"
  - Chips de tipo de documento
  - Botón de exportación (download)
  - Botón de guardar
- Editor de texto editable
- Selección de fragmentos para:
  - Expandir
  - Simplificar
  - Fundamentar
  - Cambiar tono
  - Regenerar
- Modal de resultados con "Aplicar al documento"

#### Sistema de Reglas EU AI Act
- 80+ reglas implementadas en system prompt
- Cumplimiento con CPEUM y LFPDPPP
- Disclaimer en todas las respuestas

#### JUXA Personalizados
- 6 del sistema: Civil, Penal, Laboral, Fiscal, Mercantil, Amparista
- Crear personalizados con prompt custom
- Guardar y compartir

#### Búsqueda Legal
- Scraping de SCJN y Orden Jurídico Nacional
- Análisis de resultados con IA

## Architecture
```
/app
├── backend
│   ├── server.py           # API completa
│   ├── juxa_prompts.py     # System prompts EU AI Act
│   └── requirements.txt    # + beautifulsoup4, lxml
├── frontend
│   ├── app/(tabs)
│   │   ├── index.tsx       # Chat + Canvas con todas las mejoras
│   │   ├── apps.tsx        # JUXA Custom + Herramientas
│   │   └── ...
│   └── src/utils/api.ts    # API client
```

## Key Endpoints
- `/api/canvas/create` - Crear documento
- `/api/canvas/documents` - Listar documentos
- `/api/canvas/{id}` - CRUD documento
- `/api/canvas/generate` - Generar con IA
- `/api/canvas/edit` - Editar selección
- `/api/legal/search` - Búsqueda legal
- `/api/juxa-custom` - JUXA personalizados
- `/api/juxa-custom/{id}/chat` - Chat con JUXA específico
- `/api/profile/preferences` - Preferencias onboarding
- `/api/semantic/analyze` - **NUEVO** Análisis semántico completo

## Prioritized Backlog

### Completado ✅
- [x] Modo Canvas tipo GPT
- [x] Toggle de modo mejorado
- [x] Onboarding personalizado
- [x] Historial de documentos en sidebar
- [x] Exportación a TXT/Word
- [x] Sistema de reglas EU AI Act
- [x] JUXA Personalizados (6 del sistema)
- [x] Búsqueda Legal con scraping
- [x] Análisis Semántico completo
- [x] Botones Copiar y A Canvas en chat
- [x] Acciones de edición en Canvas

### Próximo (P1)
- [ ] Integración real con Google Cloud Vertex AI
- [ ] RAG para Lex-Chat PDF
- [ ] OCR de Cédula Profesional

### Futuro (P2)
- [ ] Stripe para pagos MXN
- [ ] Videos reales en Academia
- [ ] Marketplace de plantillas

## Tech Stack
- Frontend: React Native + Expo Router
- Backend: FastAPI + Motor (MongoDB async)
- AI: Gemini via emergent-integrations
- Export: expo-file-system + expo-sharing
