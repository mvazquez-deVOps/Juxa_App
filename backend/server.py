from fastapi import FastAPI, APIRouter, HTTPException, Request, UploadFile, File, Depends
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os, logging, uuid, base64, httpx, json, random, string, re
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from passlib.context import CryptContext
from emergentintegrations.llm.chat import LlmChat, UserMessage
from bs4 import BeautifulSoup
from urllib.parse import quote_plus
from juxa_prompts import JUXA_MASTER_SYSTEM_PROMPT, JUXA_CANVAS_PROMPT, JUXA_SEMANTIC_PROMPT, get_personalized_prompt, LEGAL_SOURCES
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionResponse, CheckoutStatusResponse, CheckoutSessionRequest
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Handler para errores de validación - muestra detalles del error
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    logging.error(f"Validation error on {request.url.path}: {exc.errors()}")
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors(), "body": str(exc.body)[:500] if exc.body else None}
    )

# ===== SUBSCRIPTION PLANS (Server-side only) =====
SUBSCRIPTION_PLANS = {
    "free": {"name": "Gratis", "price": 0.0, "tokens_monthly": 500, "features": ["Chat básico", "1 consulta/día", "Gems limitados"]},
    "pro": {"name": "Pro", "price": 19.99, "tokens_monthly": 5000, "features": ["Chat ilimitado", "Escritura inteligente", "Análisis semántico", "10 Gems"]},
    "premium": {"name": "Premium", "price": 49.99, "tokens_monthly": 20000, "features": ["Todo Pro", "Gems ilimitados", "Academy completa", "Creator Hub", "API access"]},
    "corporate": {"name": "Corporativo", "price": 199.99, "tokens_monthly": 100000, "features": ["Todo Premium", "Multi-usuario", "SLA dedicado", "Soporte prioritario", "Custom Gems"]}
}

# ===== SEED DATA =====
SEED_GEMS = [
    {"gem_id": "gem_contracts", "name": "Analista de Contratos", "description": "Analiza contratos y detecta cláusulas problemáticas", "category": "Civil", "icon": "file-text", "color": "#2563EB", "prompt": "Eres un experto analista de contratos..."},
    {"gem_id": "gem_penal", "name": "Experto Penal", "description": "Asesoría especializada en derecho penal", "category": "Penal", "icon": "shield", "color": "#EF4444", "prompt": "Eres un experto en derecho penal..."},
    {"gem_id": "gem_laboral", "name": "Asesor Laboral", "description": "Consultas sobre derecho laboral y despidos", "category": "Laboral", "icon": "briefcase", "color": "#F59E0B", "prompt": "Eres un experto en derecho laboral..."},
    {"gem_id": "gem_fiscal", "name": "Consultor Fiscal", "description": "Optimización fiscal y declaraciones", "category": "Fiscal", "icon": "calculator", "color": "#10B981", "prompt": "Eres un experto en derecho fiscal..."},
    {"gem_id": "gem_mercantil", "name": "Derecho Mercantil", "description": "Constitución de sociedades y comercio", "category": "Mercantil", "icon": "building", "color": "#8B5CF6", "prompt": "Eres un experto en derecho mercantil..."},
    {"gem_id": "gem_familia", "name": "Derecho Familiar", "description": "Divorcios, custodia y pensiones", "category": "Familia", "icon": "heart", "color": "#EC4899", "prompt": "Eres un experto en derecho familiar..."},
    {"gem_id": "gem_inmobiliario", "name": "Derecho Inmobiliario", "description": "Compraventa, arrendamiento y propiedad", "category": "Inmobiliario", "icon": "home", "color": "#06B6D4", "prompt": "Eres un experto en derecho inmobiliario..."},
    {"gem_id": "gem_ip", "name": "Propiedad Intelectual", "description": "Marcas, patentes y derechos de autor", "category": "PI", "icon": "award", "color": "#D946EF", "prompt": "Eres un experto en propiedad intelectual..."},
]

SEED_ACADEMY = [
    {"video_id": "vid_01", "title": "Introducción al Derecho Constitucional", "creator": "Dr. Carlos Mendoza", "duration": "3:45", "category": "Constitucional", "likes": 1250, "views": 8900, "premium": False},
    {"video_id": "vid_02", "title": "Cómo Redactar un Contrato de Arrendamiento", "creator": "Lic. María Torres", "duration": "5:20", "category": "Civil", "likes": 890, "views": 5600, "premium": False},
    {"video_id": "vid_03", "title": "Derechos del Trabajador en México 2026", "creator": "Mtro. Juan Pérez", "duration": "4:15", "category": "Laboral", "likes": 2100, "views": 12400, "premium": True},
    {"video_id": "vid_04", "title": "Teoría del Delito: Elementos Esenciales", "creator": "Dra. Ana Gutiérrez", "duration": "6:30", "category": "Penal", "likes": 1800, "views": 9800, "premium": True},
    {"video_id": "vid_05", "title": "Amparo en 5 Minutos", "creator": "Dr. Roberto Silva", "duration": "4:55", "category": "Constitucional", "likes": 3200, "views": 18500, "premium": False},
    {"video_id": "vid_06", "title": "Due Diligence para Startups", "creator": "Lic. Diana Flores", "duration": "7:10", "category": "Mercantil", "likes": 670, "views": 3400, "premium": True},
]

SEED_RANKINGS = [
    {"rank": 1, "name": "Dr. Carlos Mendoza", "specialty": "Constitucional", "score": 98, "cases_won": 245, "reviews": 189},
    {"rank": 2, "name": "Dra. Ana Gutiérrez", "specialty": "Penal", "score": 96, "cases_won": 198, "reviews": 156},
    {"rank": 3, "name": "Lic. María Torres", "specialty": "Civil", "score": 94, "cases_won": 312, "reviews": 201},
    {"rank": 4, "name": "Mtro. Juan Pérez", "specialty": "Laboral", "score": 92, "cases_won": 167, "reviews": 134},
    {"rank": 5, "name": "Dr. Roberto Silva", "specialty": "Amparo", "score": 91, "cases_won": 289, "reviews": 178},
]

# ===== MODELS =====
class UserRegister(BaseModel):
    name: str
    email: str
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    user_id: str
    name: str
    email: str
    picture: Optional[str] = None
    legal_profile: Optional[str] = "Postulante"
    subscription: Optional[str] = "free"
    tokens_balance: Optional[int] = 500
    referral_code: Optional[str] = None

class AuthResponse(BaseModel):
    user: UserResponse
    session_token: str

class GoogleSessionRequest(BaseModel):
    session_id: str

class ConsultationCreate(BaseModel):
    title: Optional[str] = "Nueva Consulta"

class MessageSend(BaseModel):
    text: str
    attachment_name: Optional[str] = None
    attachment_data: Optional[str] = None

class CheckoutRequest(BaseModel):
    plan_id: str
    origin_url: str

class WritingAnalyze(BaseModel):
    text: str
    action: str  # expand, cite, simplify, case_theory

class GemChat(BaseModel):
    gem_id: str
    text: str

# ===== AUTH HELPERS =====
async def get_current_user(request: Request) -> dict:
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
    if not token:
        token = request.cookies.get("session_token")
    if not token:
        raise HTTPException(status_code=401, detail="No autenticado")
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Sesión inválida")
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Sesión expirada")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Usuario no encontrado")
    return user

async def create_session(user_id: str) -> str:
    session_token = f"st_{uuid.uuid4().hex}"
    await db.user_sessions.insert_one({
        "user_id": user_id, "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    })
    return session_token

def generate_referral_code():
    return "JUXA-" + ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))

def build_user_response(user: dict) -> UserResponse:
    return UserResponse(
        user_id=user["user_id"], name=user["name"], email=user["email"],
        picture=user.get("picture"), legal_profile=user.get("legal_profile", "Postulante"),
        subscription=user.get("subscription", "free"), tokens_balance=user.get("tokens_balance", 500),
        referral_code=user.get("referral_code")
    )

# ===== AUTH ROUTES =====
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(data: UserRegister):
    existing = await db.users.find_one({"email": data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="El email ya está registrado")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    ref_code = generate_referral_code()
    user_doc = {
        "user_id": user_id, "name": data.name, "email": data.email,
        "password_hash": pwd_context.hash(data.password), "picture": None,
        "legal_profile": "Postulante", "subscription": "free", "tokens_balance": 500,
        "referral_code": ref_code, "referred_by": None, "is_creator": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    session_token = await create_session(user_id)
    return AuthResponse(user=build_user_response(user_doc), session_token=session_token)

@api_router.post("/auth/login", response_model=AuthResponse)
async def login(data: UserLogin):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not pwd_context.verify(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Credenciales inválidas")
    session_token = await create_session(user["user_id"])
    return AuthResponse(user=build_user_response(user), session_token=session_token)

@api_router.post("/auth/google-session", response_model=AuthResponse)
async def google_session(data: GoogleSessionRequest):
    async with httpx.AsyncClient() as http_client:
        resp = await http_client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": data.session_id}
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Sesión de Google inválida")
    gd = resp.json()
    existing = await db.users.find_one({"email": gd["email"]}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": gd["name"], "picture": gd.get("picture")}})
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id, "name": gd["name"], "email": gd["email"],
            "picture": gd.get("picture"), "password_hash": "",
            "legal_profile": "Postulante", "subscription": "free", "tokens_balance": 500,
            "referral_code": generate_referral_code(), "referred_by": None, "is_creator": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user)
    session_token = await create_session(user_id)
    return AuthResponse(user=build_user_response(user), session_token=session_token)

@api_router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    return build_user_response(user)

@api_router.post("/auth/logout")
async def logout(request: Request):
    token = None
    auth = request.headers.get("Authorization")
    if auth and auth.startswith("Bearer "): token = auth.split(" ")[1]
    if not token: token = request.cookies.get("session_token")
    if token: await db.user_sessions.delete_many({"session_token": token})
    resp = JSONResponse(content={"message": "Sesión cerrada"})
    resp.delete_cookie("session_token")
    return resp

@api_router.put("/auth/profile")
async def update_profile(request: Request, user: dict = Depends(get_current_user)):
    body = await request.json()
    update = {}
    for field in ["legal_profile", "name", "is_creator"]:
        if field in body: update[field] = body[field]
    if update: await db.users.update_one({"user_id": user["user_id"]}, {"$set": update})
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return build_user_response(updated)

# ===== CONSULTATIONS & CHAT =====
@api_router.post("/consultations")
async def create_consultation(data: ConsultationCreate, user: dict = Depends(get_current_user)):
    cid = f"con_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    doc = {"consultation_id": cid, "user_id": user["user_id"], "title": data.title, "created_at": now, "updated_at": now, "message_count": 0}
    await db.consultations.insert_one(doc)
    uname = user.get("name", "").split(" ")[0]
    greeting = f"Hola {uname}. Saludos cordiales. Soy JUXA, tu asistente legal de Inteligencia Artificial. ¿En qué área requiere mi asistencia hoy?"
    await db.messages.insert_one({"message_id": f"msg_{uuid.uuid4().hex[:12]}", "consultation_id": cid, "role": "assistant", "text": greeting, "timestamp": now, "attachment_name": None})
    await db.consultations.update_one({"consultation_id": cid}, {"$set": {"message_count": 1, "updated_at": now}})
    # Return clean response without MongoDB _id
    return {"consultation_id": cid, "user_id": user["user_id"], "title": data.title, "created_at": now, "updated_at": now, "message_count": 1}

@api_router.get("/consultations")
async def get_consultations(user: dict = Depends(get_current_user)):
    docs = await db.consultations.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).to_list(100)
    return docs

@api_router.delete("/consultations/{cid}")
async def delete_consultation(cid: str, user: dict = Depends(get_current_user)):
    await db.consultations.delete_one({"consultation_id": cid, "user_id": user["user_id"]})
    await db.messages.delete_many({"consultation_id": cid})
    return {"message": "Eliminada"}

@api_router.get("/consultations/{cid}/messages")
async def get_messages(cid: str, user: dict = Depends(get_current_user)):
    c = await db.consultations.find_one({"consultation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not c: raise HTTPException(404, "No encontrada")
    return await db.messages.find({"consultation_id": cid}, {"_id": 0}).sort("timestamp", 1).to_list(1000)

@api_router.post("/consultations/{cid}/messages")
async def send_message(cid: str, data: MessageSend, user: dict = Depends(get_current_user)):
    c = await db.consultations.find_one({"consultation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not c: raise HTTPException(404, "No encontrada")
    now = datetime.now(timezone.utc).isoformat()
    umid = f"msg_{uuid.uuid4().hex[:12]}"
    await db.messages.insert_one({"message_id": umid, "consultation_id": cid, "role": "user", "text": data.text, "timestamp": now, "attachment_name": data.attachment_name})
    if data.attachment_data and data.attachment_name:
        await db.attachments.insert_one({"message_id": umid, "consultation_id": cid, "filename": data.attachment_name, "data": data.attachment_data, "uploaded_at": now})

    # Deduct tokens
    await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -10}})

    uname = user.get("name", "Usuario")
    lp = user.get("legal_profile", "Postulante")
    sys_msg = f"Eres JUXA, asistente legal IA. Usuario: {uname}, perfil: {lp}. Responde en español, sé preciso y profesional. Cita leyes cuando sea posible. Advierte que tus respuestas deben validarse."
    try:
        chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"juxa_{cid}", system_message=sys_msg).with_model("gemini", "gemini-3-flash-preview")
        prompt = data.text
        if data.attachment_name: prompt += f"\n[Documento: {data.attachment_name}]"
        ai_text = str(await chat.send_message(UserMessage(text=prompt)))
    except Exception as e:
        logger.error(f"AI Error: {e}")
        ai_text = "Disculpe, hubo un error. Intente nuevamente."

    ai_now = datetime.now(timezone.utc).isoformat()
    ai_msg_id = f"msg_{uuid.uuid4().hex[:12]}"
    ai_msg_doc = {"message_id": ai_msg_id, "consultation_id": cid, "role": "assistant", "text": ai_text, "timestamp": ai_now, "attachment_name": None}
    await db.messages.insert_one(ai_msg_doc)
    mc = await db.messages.count_documents({"consultation_id": cid})
    await db.consultations.update_one({"consultation_id": cid}, {"$set": {"updated_at": ai_now, "message_count": mc}})
    if mc <= 3:
        await db.consultations.update_one({"consultation_id": cid}, {"$set": {"title": data.text[:50] + ("..." if len(data.text) > 50 else "")}})
    # Return clean response without MongoDB _id
    return {"message_id": ai_msg_id, "consultation_id": cid, "role": "assistant", "text": ai_text, "timestamp": ai_now, "attachment_name": None}

# ===== SEMANTIC ANALYSIS =====
@api_router.get("/analysis/{cid}")
async def get_analysis(cid: str, user: dict = Depends(get_current_user)):
    c = await db.consultations.find_one({"consultation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not c: raise HTTPException(404)
    msgs = await db.messages.find({"consultation_id": cid}, {"_id": 0}).sort("timestamp", 1).to_list(50)
    if len(msgs) <= 1:
        return {"consultation_id": cid, "status": "esperando_consulta", "topics": [], "risk_level": None, "relevant_areas": [], "context_summary": "Esperando primera consulta..."}
    conv = "\n".join([f"{m['role']}: {m['text']}" for m in msgs])
    try:
        ac = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"analysis_{cid}_{uuid.uuid4().hex[:6]}", system_message='Analiza esta conversación legal y responde SOLO en JSON: {"topics":[],"risk_level":"bajo|medio|alto|crítico","relevant_areas":[],"context_summary":"..."}').with_model("gemini", "gemini-3-flash-preview")
        r = str(await ac.send_message(UserMessage(text=conv))).strip()
        if "{" in r:
            d = json.loads(r[r.index("{"):r.rindex("}") + 1])
        else:
            d = {"topics": [], "risk_level": "bajo", "relevant_areas": [], "context_summary": r}
        return {"consultation_id": cid, "status": "completado", **d}
    except:
        return {"consultation_id": cid, "status": "error", "topics": [], "risk_level": None, "relevant_areas": [], "context_summary": "Error en análisis."}

# ===== SEMANTIC ANALYSIS - FULL TEXT =====
class SemanticAnalysisRequest(BaseModel):
    text: str
    analysis_type: str = "full"  # full, articles, strategy, risks

@api_router.post("/semantic/analyze")
async def semantic_analyze(data: SemanticAnalysisRequest, user: dict = Depends(get_current_user)):
    """Análisis semántico completo de un texto legal"""
    balance = user.get("tokens_balance", 0)
    if balance < 20:
        raise HTTPException(400, "Tokens insuficientes")
    
    if not data.text.strip():
        raise HTTPException(400, "Texto vacío")
    
    try:
        analysis_prompt = f"""Analiza el siguiente texto legal y proporciona un análisis estructurado:

TEXTO A ANALIZAR:
{data.text}

Responde OBLIGATORIAMENTE en formato JSON con esta estructura exacta:
{{
  "resumen": "Resumen ejecutivo del análisis en 2-3 oraciones",
  "articulos_aplicables": [
    {{
      "numero": "Artículo X",
      "ley": "Nombre de la Ley/Código",
      "relevancia": "alta|media|baja",
      "explicacion": "Por qué aplica este artículo"
    }}
  ],
  "jurisprudencias_sugeridas": [
    {{
      "tema": "Tema de la jurisprudencia",
      "aplicacion": "Cómo aplica al caso"
    }}
  ],
  "nivel_riesgo": "bajo|medio|alto|crítico",
  "areas_derecho": ["Civil", "Penal", etc.],
  "plazos_importantes": ["Descripción del plazo si aplica"],
  "fortalezas": ["Lista de puntos fuertes del caso/documento"],
  "debilidades": ["Lista de puntos débiles o riesgos"],
  "estrategia_sugerida": "Recomendación estratégica principal",
  "advertencias": ["Lista de advertencias importantes"]
}}"""
        
        llm = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"semantic_{uuid.uuid4().hex[:8]}",
            system_message=JUXA_SEMANTIC_PROMPT
        ).with_model("gemini", "gemini-3-flash-preview")
        
        response = str(await llm.send_message(UserMessage(text=analysis_prompt)))
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -20}})
        
        # Intentar parsear JSON
        try:
            if "{" in response:
                json_str = response[response.index("{"):response.rindex("}") + 1]
                analysis_data = json.loads(json_str)
            else:
                analysis_data = {"resumen": response, "articulos_aplicables": [], "nivel_riesgo": "medio"}
        except:
            analysis_data = {"resumen": response, "articulos_aplicables": [], "nivel_riesgo": "medio"}
        
        return {
            "status": "completado",
            "tokens_used": 20,
            **analysis_data
        }
    except Exception as e:
        logger.error(f"Semantic analysis error: {e}")
        raise HTTPException(500, "Error en análisis semántico")

# ===== GEMS =====
@api_router.get("/gems")
async def get_gems(user: dict = Depends(get_current_user)):
    db_gems = await db.gems.find({}, {"_id": 0}).to_list(100)
    if not db_gems:
        for g in SEED_GEMS:
            await db.gems.insert_one({**g, "creator_id": "system", "uses": random.randint(100, 5000), "rating": round(random.uniform(4.0, 5.0), 1)})
        db_gems = await db.gems.find({}, {"_id": 0}).to_list(100)
    return db_gems

@api_router.post("/gems/chat")
async def gem_chat(data: GemChat, user: dict = Depends(get_current_user)):
    gem = await db.gems.find_one({"gem_id": data.gem_id}, {"_id": 0})
    if not gem: raise HTTPException(404, "Gem no encontrado")
    await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -10}})
    try:
        gc = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"gem_{data.gem_id}_{uuid.uuid4().hex[:6]}", system_message=gem.get("prompt", "Eres un experto legal.") + " Responde en español.").with_model("gemini", "gemini-3-flash-preview")
        result = str(await gc.send_message(UserMessage(text=data.text)))
        return {"response": result, "gem_id": data.gem_id, "tokens_used": 10}
    except:
        return {"response": "Error al procesar.", "gem_id": data.gem_id, "tokens_used": 0}

# ===== ACADEMY =====
@api_router.get("/academy/videos")
async def get_academy_videos(user: dict = Depends(get_current_user)):
    vids = await db.academy_videos.find({}, {"_id": 0}).to_list(100)
    if not vids:
        for v in SEED_ACADEMY:
            await db.academy_videos.insert_one({**v, "created_at": datetime.now(timezone.utc).isoformat()})
        vids = await db.academy_videos.find({}, {"_id": 0}).to_list(100)
    return vids

@api_router.post("/academy/videos/{vid}/like")
async def like_video(vid: str, user: dict = Depends(get_current_user)):
    await db.academy_videos.update_one({"video_id": vid}, {"$inc": {"likes": 1}})
    return {"liked": True}

# ===== REFERRALS =====
@api_router.get("/referrals/stats")
async def get_referral_stats(user: dict = Depends(get_current_user)):
    code = user.get("referral_code", "")
    count = await db.users.count_documents({"referred_by": code})
    rewards = []
    if count >= 1: rewards.append({"threshold": 1, "reward": "100 Tokens JUXA", "unlocked": True})
    else: rewards.append({"threshold": 1, "reward": "100 Tokens JUXA", "unlocked": False})
    if count >= 3: rewards.append({"threshold": 3, "reward": "1 Mes Pro Gratis", "unlocked": True})
    else: rewards.append({"threshold": 3, "reward": "1 Mes Pro Gratis", "unlocked": False})
    if count >= 5: rewards.append({"threshold": 5, "reward": "500 Tokens + Badge Embajador", "unlocked": True})
    else: rewards.append({"threshold": 5, "reward": "500 Tokens + Badge Embajador", "unlocked": False})
    if count >= 10: rewards.append({"threshold": 10, "reward": "1 Mes Premium Gratis", "unlocked": True})
    else: rewards.append({"threshold": 10, "reward": "1 Mes Premium Gratis", "unlocked": False})
    return {"referral_code": code, "referral_link": f"https://techlegal.io/ref/{code}", "total_referrals": count, "rewards": rewards}

@api_router.post("/referrals/apply")
async def apply_referral(request: Request, user: dict = Depends(get_current_user)):
    body = await request.json()
    code = body.get("code", "")
    referrer = await db.users.find_one({"referral_code": code}, {"_id": 0})
    if not referrer: raise HTTPException(400, "Código inválido")
    if referrer["user_id"] == user["user_id"]: raise HTTPException(400, "No puedes usar tu propio código")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"referred_by": code}})
    await db.users.update_one({"user_id": referrer["user_id"]}, {"$inc": {"tokens_balance": 100}})
    return {"message": "Código aplicado exitosamente"}

# ===== TOKENS =====
@api_router.get("/tokens/balance")
async def get_token_balance(user: dict = Depends(get_current_user)):
    plan = SUBSCRIPTION_PLANS.get(user.get("subscription", "free"), SUBSCRIPTION_PLANS["free"])
    return {"balance": user.get("tokens_balance", 0), "monthly_limit": plan["tokens_monthly"], "subscription": user.get("subscription", "free")}

@api_router.get("/tokens/predict")
async def predict_tokens(action: str = "chat", user: dict = Depends(get_current_user)):
    costs = {"chat": 10, "writing": 15, "analysis": 20, "gem": 10, "case_theory": 25}
    cost = costs.get(action, 10)
    balance = user.get("tokens_balance", 0)
    return {"action": action, "estimated_cost": cost, "current_balance": balance, "sufficient": balance >= cost}

# ===== SUBSCRIPTIONS (STRIPE) =====
@api_router.get("/subscriptions/plans")
async def get_plans():
    return [{"plan_id": k, **v} for k, v in SUBSCRIPTION_PLANS.items()]

@api_router.post("/subscriptions/checkout")
async def create_checkout(data: CheckoutRequest, request: Request, user: dict = Depends(get_current_user)):
    plan = SUBSCRIPTION_PLANS.get(data.plan_id)
    if not plan: raise HTTPException(400, "Plan inválido")
    if plan["price"] == 0: raise HTTPException(400, "Plan gratuito no requiere pago")

    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)

    success_url = f"{data.origin_url}/monetize?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{data.origin_url}/monetize"

    checkout_req = CheckoutSessionRequest(
        amount=plan["price"], currency="usd",
        success_url=success_url, cancel_url=cancel_url,
        metadata={"user_id": user["user_id"], "plan_id": data.plan_id, "user_email": user["email"]}
    )
    session = await stripe_checkout.create_checkout_session(checkout_req)

    await db.payment_transactions.insert_one({
        "transaction_id": f"txn_{uuid.uuid4().hex[:12]}", "session_id": session.session_id,
        "user_id": user["user_id"], "plan_id": data.plan_id,
        "amount": plan["price"], "currency": "usd",
        "payment_status": "initiated", "status": "pending",
        "metadata": {"plan_id": data.plan_id, "user_email": user["email"]},
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    return {"url": session.url, "session_id": session.session_id}

@api_router.get("/subscriptions/status/{session_id}")
async def check_payment_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)

    status = await stripe_checkout.get_checkout_status(session_id)

    txn = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if txn and txn.get("payment_status") != "paid":
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"payment_status": status.payment_status, "status": status.status}}
        )
        if status.payment_status == "paid":
            plan_id = txn.get("plan_id", "pro")
            plan = SUBSCRIPTION_PLANS.get(plan_id, SUBSCRIPTION_PLANS["pro"])
            await db.users.update_one(
                {"user_id": user["user_id"]},
                {"$set": {"subscription": plan_id, "tokens_balance": plan["tokens_monthly"]}}
            )
    return {"status": status.status, "payment_status": status.payment_status, "amount_total": status.amount_total, "currency": status.currency}

@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    try:
        host_url = str(request.base_url).rstrip("/")
        webhook_url = f"{host_url}api/webhook/stripe"
        sc = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
        event = await sc.handle_webhook(body, sig)
        if event.payment_status == "paid":
            await db.payment_transactions.update_one(
                {"session_id": event.session_id},
                {"$set": {"payment_status": "paid", "status": "complete"}}
            )
        return {"received": True}
    except Exception as e:
        logger.error(f"Webhook error: {e}")
        return {"received": False}

# ===== CREATOR HUB =====
@api_router.get("/creator/dashboard")
async def creator_dashboard(user: dict = Depends(get_current_user)):
    gems_count = await db.gems.count_documents({"creator_id": user["user_id"]})
    videos_count = await db.academy_videos.count_documents({"creator_id": user.get("user_id")})
    return {
        "is_creator": user.get("is_creator", False),
        "gems_published": gems_count, "videos_published": videos_count,
        "total_earnings": round(random.uniform(100, 5000), 2),
        "total_views": random.randint(1000, 50000),
        "conversion_rate": round(random.uniform(2, 15), 1),
        "monthly_earnings": [
            {"month": "Ene", "amount": round(random.uniform(200, 800), 2)},
            {"month": "Feb", "amount": round(random.uniform(200, 800), 2)},
            {"month": "Mar", "amount": round(random.uniform(200, 800), 2)},
        ]
    }

@api_router.post("/creator/become")
async def become_creator(user: dict = Depends(get_current_user)):
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"is_creator": True}})
    return {"message": "Ahora eres un Creador JUXA", "is_creator": True}

# ===== WRITING INTELLIGENT MODULE =====
class WritingRequest(BaseModel):
    prompt: str

class ToolAnalyzeRequest(BaseModel):
    tool_id: str
    prompt: str

class AgentChatRequest(BaseModel):
    agent_id: str
    message: str

class OCRRequest(BaseModel):
    image_base64: str

@api_router.post("/writing/analyze")
async def writing_analyze(data: WritingRequest, user: dict = Depends(get_current_user)):
    """Analiza texto legal con IA - Fundamentar, Cambiar Tono, Detectar Debilidades, Sugerir Pruebas"""
    balance = user.get("tokens_balance", 0)
    if balance < 15:
        raise HTTPException(400, "Tokens insuficientes")
    
    system_prompt = """Eres JUXA, un asistente legal de IA altamente especializado en derecho mexicano.
Responde de manera profesional, técnica y precisa. Cita jurisprudencias y artículos de ley cuando sea relevante.
Mantén un tono judicial y formal."""
    
    try:
        llm = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"write_{uuid.uuid4().hex[:8]}", system_message=system_prompt).with_model("gemini", "gemini-3-flash-preview")
        response = str(await llm.send_message(UserMessage(text=data.prompt)))
        
        # Deduct tokens
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -15}})
        
        return {"response": response, "tokens_used": 15}
    except Exception as e:
        logger.error(f"Writing analyze error: {e}")
        raise HTTPException(500, "Error al procesar")

@api_router.post("/writing/chat")
async def writing_chat(data: WritingRequest, user: dict = Depends(get_current_user)):
    """Chat contextual con el documento"""
    balance = user.get("tokens_balance", 0)
    if balance < 10:
        raise HTTPException(400, "Tokens insuficientes")
    
    system_prompt = """Eres JUXA, un asistente legal de IA. Ayudas a los abogados a analizar y mejorar sus documentos legales.
Responde de manera concisa pero completa. Si el usuario pregunta sobre el documento, utiliza el contexto proporcionado."""
    
    try:
        llm = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"wchat_{uuid.uuid4().hex[:8]}", system_message=system_prompt).with_model("gemini", "gemini-3-flash-preview")
        response = str(await llm.send_message(UserMessage(text=data.prompt)))
        
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -10}})
        
        return {"response": response, "tokens_used": 10}
    except Exception as e:
        logger.error(f"Writing chat error: {e}")
        raise HTTPException(500, "Error al procesar")

@api_router.post("/writing/export")
async def writing_export(request: Request, user: dict = Depends(get_current_user)):
    """Exportar documento - placeholder para Google Docs integration"""
    body = await request.json()
    content = body.get("content", "")
    format_type = body.get("format", "pdf")
    
    # Placeholder - would integrate with Google Docs API
    return {"message": f"Documento exportado como {format_type}", "format": format_type, "chars": len(content)}

# ===== TOOLS (Herramientas JUXA) =====
@api_router.post("/tools/analyze")
async def tool_analyze(data: ToolAnalyzeRequest, user: dict = Depends(get_current_user)):
    """Ejecuta una herramienta JUXA (Lex-Chat PDF, Teoría del Caso, Predictor)"""
    balance = user.get("tokens_balance", 0)
    if balance < 20:
        raise HTTPException(400, "Tokens insuficientes")
    
    tool_prompts = {
        "lex-chat-pdf": """Eres un experto en análisis de documentos legales. 
El usuario ha subido un documento y quiere "platicar" con él.
Extrae datos clave, identifica cláusulas importantes, y responde preguntas sobre el contenido.
Utiliza técnicas de RAG (Retrieval Augmented Generation) para proporcionar respuestas precisas.""",
        
        "teoria-caso": """Eres un experto en teoría del caso.
Genera una matriz estructurada con:
1. HECHOS RELEVANTES - Lista ordenada cronológicamente
2. PRUEBAS DISPONIBLES - Documentales, testimoniales, periciales
3. FUNDAMENTOS LEGALES - Artículos de ley y jurisprudencias aplicables
4. FORTALEZAS Y DEBILIDADES - Análisis objetivo del caso
5. ESTRATEGIA RECOMENDADA - Plan de acción sugerido""",
        
        "predictor": """Eres un analista judicial experto.
Evalúa la probabilidad de éxito del caso considerando:
- El rol del usuario (Actor/Demandado/Juez)
- La materia legal
- Los precedentes jurisprudenciales
- La fortaleza de las pruebas

Proporciona:
1. Probabilidad estimada de éxito (0-100%)
2. Factores a favor
3. Factores en contra
4. Estrategia recomendada según el rol
5. Advertencias y consideraciones"""
    }
    
    system_prompt = tool_prompts.get(data.tool_id, "Eres un asistente legal experto.")
    
    try:
        llm = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"tool_{uuid.uuid4().hex[:8]}", system_message=system_prompt).with_model("gemini", "gemini-3-flash-preview")
        response = str(await llm.send_message(UserMessage(text=data.prompt)))
        
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -20}})
        
        return {"result": response, "tool_id": data.tool_id, "tokens_used": 20}
    except Exception as e:
        logger.error(f"Tool analyze error: {e}")
        raise HTTPException(500, "Error al procesar")

# ===== AGENTS (Marketplace de Agentes @) =====
SEED_AGENTS = [
    {"agent_id": "postulante", "name": "@postulante", "description": "Modo estándar para abogados", "prompt": "Actúa como un abogado postulante mexicano con experiencia en litigio.", "creator": "JUXA", "uses": 15000},
    {"agent_id": "mercantil", "name": "@especialista-mercantil", "description": "Experto en derecho mercantil", "prompt": "Eres un especialista en derecho mercantil mexicano con enfoque en sociedades y contratos comerciales.", "creator": "JUXA", "uses": 8500},
    {"agent_id": "penal", "name": "@defensor-penal", "description": "Especializado en defensa penal", "prompt": "Eres un defensor penal experto en el sistema acusatorio mexicano.", "creator": "JUXA", "uses": 7200},
    {"agent_id": "juez", "name": "@perspectiva-juez", "description": "Analiza desde la óptica del juzgador", "prompt": "Analiza como si fueras un juez mexicano, evaluando imparcialmente los argumentos de las partes.", "creator": "JUXA", "uses": 6800},
    {"agent_id": "amparo", "name": "@amparista", "description": "Especialista en juicio de amparo", "prompt": "Eres un experto en juicio de amparo mexicano, incluyendo amparo directo e indirecto.", "creator": "JUXA", "uses": 5600},
]

@api_router.get("/agents")
async def list_agents(user: dict = Depends(get_current_user)):
    """Lista todos los agentes disponibles"""
    custom_agents = await db.agents.find({"$or": [{"creator_id": user["user_id"]}, {"public": True}]}, {"_id": 0}).to_list(100)
    return SEED_AGENTS + custom_agents

@api_router.post("/agents/chat")
async def agent_chat(data: AgentChatRequest, user: dict = Depends(get_current_user)):
    """Chat con un agente personalizado"""
    balance = user.get("tokens_balance", 0)
    if balance < 10:
        raise HTTPException(400, "Tokens insuficientes")
    
    # Find agent
    agent = next((a for a in SEED_AGENTS if a["agent_id"] == data.agent_id), None)
    if not agent:
        agent = await db.agents.find_one({"agent_id": data.agent_id}, {"_id": 0})
    if not agent:
        raise HTTPException(404, "Agente no encontrado")
    
    try:
        llm = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"agent_{uuid.uuid4().hex[:8]}", system_message=agent["prompt"]).with_model("gemini", "gemini-3-flash-preview")
        response = str(await llm.send_message(UserMessage(text=data.message)))
        
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -10}})
        
        return {"response": response, "agent_id": data.agent_id, "tokens_used": 10}
    except Exception as e:
        logger.error(f"Agent chat error: {e}")
        raise HTTPException(500, "Error al procesar")

@api_router.post("/agents/create")
async def create_agent(request: Request, user: dict = Depends(get_current_user)):
    """Crear un agente personalizado"""
    body = await request.json()
    agent_id = f"agent_{uuid.uuid4().hex[:8]}"
    agent = {
        "agent_id": agent_id,
        "name": body.get("name", "@custom"),
        "description": body.get("description", "Agente personalizado"),
        "prompt": body.get("prompt", ""),
        "creator_id": user["user_id"],
        "creator": user.get("name", "Usuario"),
        "public": body.get("public", False),
        "uses": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.agents.insert_one(agent)
    return {**agent, "_id": None}

# ===== OCR (Cédula Profesional) =====
@api_router.post("/ocr/scan-cedula")
async def scan_cedula(data: OCRRequest, user: dict = Depends(get_current_user)):
    """Escanea una cédula profesional con OCR - placeholder para Google Vision"""
    # Placeholder - would integrate with Google Cloud Vision API
    # For now, simulate OCR result
    mock_result = {
        "validated": True,
        "full_name": user.get("name", "Nombre del Usuario"),
        "cedula_number": f"CEP-{random.randint(1000000, 9999999)}",
        "profession": "LICENCIADO EN DERECHO",
        "university": "Universidad Nacional Autónoma de México",
        "issue_date": "2020-06-15",
        "confidence": 0.94
    }
    return mock_result

# ===== RANKINGS =====
@api_router.get("/rankings")
async def get_rankings(user: dict = Depends(get_current_user)):
    return SEED_RANKINGS

# ===== CANVAS MODE - DOCUMENTO EDITABLE =====
class CanvasDocument(BaseModel):
    title: str = "Nuevo Documento"
    content: str = ""
    document_type: str = "general"  # demanda, contestacion, contrato, oficio, etc.

class CanvasEditRequest(BaseModel):
    document_id: str
    selection_start: int
    selection_end: int
    action: str  # expand, simplify, fundamentar, tone, regenerate
    selected_text: str
    context: Optional[str] = ""

class CanvasGenerateRequest(BaseModel):
    document_type: str
    prompt: str
    context: Optional[str] = ""

@api_router.post("/canvas/create")
async def create_canvas_document(data: CanvasDocument, user: dict = Depends(get_current_user)):
    """Crear un nuevo documento Canvas"""
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "document_id": doc_id,
        "user_id": user["user_id"],
        "title": data.title,
        "content": data.content,
        "document_type": data.document_type,
        "versions": [{"content": data.content, "timestamp": now}],
        "created_at": now,
        "updated_at": now
    }
    await db.canvas_documents.insert_one(doc)
    return {"document_id": doc_id, "title": data.title, "content": data.content, "created_at": now}

@api_router.get("/canvas/documents")
async def list_canvas_documents(user: dict = Depends(get_current_user)):
    """Listar documentos Canvas del usuario"""
    docs = await db.canvas_documents.find(
        {"user_id": user["user_id"]}, 
        {"_id": 0, "versions": 0}
    ).sort("updated_at", -1).to_list(100)
    return docs

@api_router.get("/canvas/{doc_id}")
async def get_canvas_document(doc_id: str, user: dict = Depends(get_current_user)):
    """Obtener documento Canvas específico"""
    doc = await db.canvas_documents.find_one(
        {"document_id": doc_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not doc:
        raise HTTPException(404, "Documento no encontrado")
    return doc

@api_router.put("/canvas/{doc_id}")
async def update_canvas_document(doc_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Actualizar contenido del documento Canvas"""
    body = await request.json()
    content = body.get("content", "")
    title = body.get("title")
    
    doc = await db.canvas_documents.find_one({"document_id": doc_id, "user_id": user["user_id"]})
    if not doc:
        raise HTTPException(404, "Documento no encontrado")
    
    now = datetime.now(timezone.utc).isoformat()
    update = {"content": content, "updated_at": now}
    if title:
        update["title"] = title
    
    # Guardar versión
    await db.canvas_documents.update_one(
        {"document_id": doc_id},
        {
            "$set": update,
            "$push": {"versions": {"content": content, "timestamp": now}}
        }
    )
    return {"document_id": doc_id, "updated": True}

@api_router.post("/canvas/generate")
async def generate_canvas_content(data: CanvasGenerateRequest, user: dict = Depends(get_current_user)):
    """Generar contenido nuevo para Canvas con IA"""
    logger.info(f"Canvas generate request: document_type={data.document_type}, prompt={data.prompt[:50]}...")
    
    balance = user.get("tokens_balance", 0)
    if balance < 25:
        logger.warning(f"Insufficient tokens: {balance} < 25")
        raise HTTPException(400, "Tokens insuficientes. Necesitas al menos 25 tokens.")
    
    document_prompts = {
        "demanda": "Redacta una demanda civil profesional con todos los elementos formales requeridos por la legislación mexicana.",
        "contestacion": "Redacta una contestación de demanda con excepciones y defensas procedentes.",
        "contrato": "Redacta un contrato con todas las cláusulas esenciales y de estilo.",
        "amparo": "Redacta una demanda de amparo con conceptos de violación bien fundamentados.",
        "oficio": "Redacta un oficio formal dirigido a la autoridad correspondiente.",
        "escrito": "Redacta un escrito procesal con la estructura formal requerida."
    }
    
    base_instruction = document_prompts.get(data.document_type, "Redacta un documento legal profesional.")
    full_prompt = f"{base_instruction}\n\nInstrucciones específicas: {data.prompt}"
    if data.context:
        full_prompt += f"\n\nContexto adicional: {data.context}"
    
    try:
        user_profile = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
        system_prompt = get_personalized_prompt(user_profile) if user_profile else JUXA_CANVAS_PROMPT
        
        llm = LlmChat(
            api_key=EMERGENT_LLM_KEY, 
            session_id=f"canvas_{uuid.uuid4().hex[:8]}", 
            system_message=system_prompt
        ).with_model("gemini", "gemini-3-flash-preview")
        
        response = str(await llm.send_message(UserMessage(text=full_prompt)))
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -25}})
        
        return {"content": response, "tokens_used": 25, "document_type": data.document_type}
    except Exception as e:
        logger.error(f"Canvas generate error: {e}")
        raise HTTPException(500, "Error al generar documento")

@api_router.post("/canvas/edit")
async def edit_canvas_selection(data: CanvasEditRequest, user: dict = Depends(get_current_user)):
    """Editar una selección específica del documento Canvas"""
    balance = user.get("tokens_balance", 0)
    if balance < 15:
        raise HTTPException(400, "Tokens insuficientes")
    
    action_prompts = {
        "expand": f"Expande y desarrolla profesionalmente el siguiente fragmento, añadiendo fundamentación legal y detalle:\n\n\"{data.selected_text}\"",
        "simplify": f"Simplifica el siguiente fragmento para hacerlo más claro y comprensible, sin perder precisión técnica:\n\n\"{data.selected_text}\"",
        "fundamentar": f"Fundamenta jurídicamente el siguiente fragmento con artículos específicos, leyes y jurisprudencias mexicanas relevantes:\n\n\"{data.selected_text}\"",
        "tone": f"Transforma el siguiente fragmento a un tono judicial formal y técnico:\n\n\"{data.selected_text}\"",
        "regenerate": f"Reescribe completamente el siguiente fragmento manteniendo su intención pero mejorando su redacción:\n\n\"{data.selected_text}\""
    }
    
    prompt = action_prompts.get(data.action, data.selected_text)
    if data.context:
        prompt += f"\n\nContexto del documento: {data.context}"
    
    try:
        user_profile = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
        system_prompt = get_personalized_prompt(user_profile) if user_profile else JUXA_CANVAS_PROMPT
        
        llm = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"edit_{uuid.uuid4().hex[:8]}",
            system_message=system_prompt
        ).with_model("gemini", "gemini-3-flash-preview")
        
        response = str(await llm.send_message(UserMessage(text=prompt)))
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -15}})
        
        return {
            "edited_text": response,
            "action": data.action,
            "selection_start": data.selection_start,
            "selection_end": data.selection_end,
            "tokens_used": 15
        }
    except Exception as e:
        logger.error(f"Canvas edit error: {e}")
        raise HTTPException(500, "Error al editar")

# ===== SCRAPING DE FUENTES LEGALES MEXICANAS =====
class LegalSearchRequest(BaseModel):
    query: str
    source: str = "all"  # scjn, orden_juridico, dof, all
    limit: int = 10

async def scrape_scjn(query: str, limit: int = 10) -> List[Dict]:
    """Scrape del Semanario Judicial de la Federación"""
    results = []
    try:
        encoded_query = quote_plus(query)
        search_url = f"https://sjf2.scjn.gob.mx/busqueda-principal-tesis?q={encoded_query}"
        
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            headers = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept": "text/html,application/xhtml+xml"
            }
            response = await client.get(search_url, headers=headers)
            
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'lxml')
                # Buscar resultados de tesis/jurisprudencias
                items = soup.find_all('div', class_=re.compile(r'resultado|tesis|jurisprudencia', re.I))[:limit]
                
                for item in items:
                    title_elem = item.find(['h3', 'h4', 'a', 'strong'])
                    text_elem = item.find(['p', 'span', 'div'], class_=re.compile(r'texto|contenido|resumen', re.I))
                    
                    if title_elem:
                        results.append({
                            "source": "SCJN - Semanario Judicial",
                            "title": title_elem.get_text(strip=True)[:200],
                            "text": text_elem.get_text(strip=True)[:500] if text_elem else "",
                            "url": "https://sjf.scjn.gob.mx",
                            "type": "jurisprudencia"
                        })
    except Exception as e:
        logger.error(f"SCJN scrape error: {e}")
    
    # Si no hay resultados del scraping, usar IA para generar búsqueda contextual
    if not results:
        results.append({
            "source": "SCJN - Semanario Judicial",
            "title": f"Búsqueda: {query}",
            "text": "Consulta directamente en https://sjf.scjn.gob.mx para resultados actualizados",
            "url": "https://sjf.scjn.gob.mx",
            "type": "referencia"
        })
    
    return results

async def scrape_orden_juridico(query: str, limit: int = 10) -> List[Dict]:
    """Scrape del Orden Jurídico Nacional"""
    results = []
    try:
        encoded_query = quote_plus(query)
        search_url = f"http://www.ordenjuridico.gob.mx/busqueda/busqueda.php?q={encoded_query}"
        
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            headers = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept": "text/html,application/xhtml+xml"
            }
            response = await client.get(search_url, headers=headers)
            
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'lxml')
                items = soup.find_all(['tr', 'div', 'li'], class_=re.compile(r'resultado|ley|reglamento', re.I))[:limit]
                
                for item in items:
                    link = item.find('a')
                    if link:
                        results.append({
                            "source": "Orden Jurídico Nacional",
                            "title": link.get_text(strip=True)[:200],
                            "text": item.get_text(strip=True)[:500],
                            "url": f"http://www.ordenjuridico.gob.mx{link.get('href', '')}",
                            "type": "legislacion"
                        })
    except Exception as e:
        logger.error(f"Orden Juridico scrape error: {e}")
    
    if not results:
        results.append({
            "source": "Orden Jurídico Nacional",
            "title": f"Búsqueda: {query}",
            "text": "Consulta directamente en http://www.ordenjuridico.gob.mx",
            "url": "http://www.ordenjuridico.gob.mx",
            "type": "referencia"
        })
    
    return results

@api_router.post("/legal/search")
async def search_legal_sources(data: LegalSearchRequest, user: dict = Depends(get_current_user)):
    """Buscar en fuentes legales mexicanas oficiales"""
    all_results = []
    
    if data.source in ["scjn", "all"]:
        scjn_results = await scrape_scjn(data.query, data.limit)
        all_results.extend(scjn_results)
    
    if data.source in ["orden_juridico", "all"]:
        oj_results = await scrape_orden_juridico(data.query, data.limit)
        all_results.extend(oj_results)
    
    # Enriquecer resultados con IA
    if all_results:
        try:
            llm = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"search_{uuid.uuid4().hex[:6]}",
                system_message="Eres un experto en derecho mexicano. Analiza los resultados de búsqueda y proporciona un resumen de cómo aplican al tema consultado."
            ).with_model("gemini", "gemini-3-flash-preview")
            
            summary_prompt = f"Tema de búsqueda: {data.query}\n\nResultados encontrados:\n"
            for r in all_results[:5]:
                summary_prompt += f"- {r['title']}: {r['text'][:100]}...\n"
            summary_prompt += "\nProporciona un análisis breve de cómo estos resultados aplican al tema."
            
            analysis = str(await llm.send_message(UserMessage(text=summary_prompt)))
            
            return {
                "query": data.query,
                "results": all_results[:data.limit],
                "analysis": analysis,
                "sources_consulted": ["SCJN", "Orden Jurídico Nacional"]
            }
        except Exception as e:
            logger.error(f"Analysis error: {e}")
    
    return {
        "query": data.query,
        "results": all_results[:data.limit],
        "analysis": None,
        "sources_consulted": ["SCJN", "Orden Jurídico Nacional"]
    }

# ===== JUXA PERSONALIZADOS (antes Gems) =====
class JuxaPersonalizadoCreate(BaseModel):
    name: str
    description: str
    specialty: str  # civil, penal, laboral, etc.
    system_prompt: str
    icon: str = "star"
    color: str = "#2563EB"
    is_public: bool = False

@api_router.get("/juxa-custom")
async def list_juxa_personalizados(user: dict = Depends(get_current_user)):
    """Listar JUXA personalizados del usuario y públicos"""
    # JUXA predefinidos del sistema
    system_juxas = [
        {
            "juxa_id": "juxa_civil",
            "name": "JUXA Civil",
            "description": "Especialista en derecho civil, contratos, obligaciones y propiedad",
            "specialty": "Civil",
            "icon": "file-text",
            "color": "#2563EB",
            "creator": "JUXA",
            "is_system": True,
            "uses": 15000
        },
        {
            "juxa_id": "juxa_penal",
            "name": "JUXA Penal",
            "description": "Experto en derecho penal, defensa y procedimiento acusatorio",
            "specialty": "Penal",
            "icon": "shield",
            "color": "#EF4444",
            "creator": "JUXA",
            "is_system": True,
            "uses": 12000
        },
        {
            "juxa_id": "juxa_laboral",
            "name": "JUXA Laboral",
            "description": "Especialista en derecho del trabajo, despidos y prestaciones",
            "specialty": "Laboral",
            "icon": "briefcase",
            "color": "#F59E0B",
            "creator": "JUXA",
            "is_system": True,
            "uses": 11000
        },
        {
            "juxa_id": "juxa_fiscal",
            "name": "JUXA Fiscal",
            "description": "Experto en derecho fiscal, impuestos y auditorías",
            "specialty": "Fiscal",
            "icon": "calculator",
            "color": "#10B981",
            "creator": "JUXA",
            "is_system": True,
            "uses": 8500
        },
        {
            "juxa_id": "juxa_mercantil",
            "name": "JUXA Mercantil",
            "description": "Especialista en sociedades, comercio y títulos de crédito",
            "specialty": "Mercantil",
            "icon": "building",
            "color": "#8B5CF6",
            "creator": "JUXA",
            "is_system": True,
            "uses": 7200
        },
        {
            "juxa_id": "juxa_amparo",
            "name": "JUXA Amparista",
            "description": "Experto en juicio de amparo directo e indirecto",
            "specialty": "Constitucional",
            "icon": "award",
            "color": "#EC4899",
            "creator": "JUXA",
            "is_system": True,
            "uses": 9800
        }
    ]
    
    # Obtener JUXA personalizados del usuario
    custom_juxas = await db.juxa_personalizados.find(
        {"$or": [{"creator_id": user["user_id"]}, {"is_public": True}]},
        {"_id": 0}
    ).to_list(100)
    
    return {"system": system_juxas, "custom": custom_juxas}

@api_router.post("/juxa-custom/create")
async def create_juxa_personalizado(data: JuxaPersonalizadoCreate, user: dict = Depends(get_current_user)):
    """Crear un JUXA personalizado"""
    juxa_id = f"juxa_custom_{uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()
    
    juxa = {
        "juxa_id": juxa_id,
        "name": data.name,
        "description": data.description,
        "specialty": data.specialty,
        "system_prompt": data.system_prompt,
        "icon": data.icon,
        "color": data.color,
        "creator_id": user["user_id"],
        "creator": user.get("name", "Usuario"),
        "is_public": data.is_public,
        "is_system": False,
        "uses": 0,
        "created_at": now
    }
    
    await db.juxa_personalizados.insert_one(juxa)
    return {**juxa, "_id": None}

@api_router.post("/juxa-custom/{juxa_id}/chat")
async def chat_with_juxa(juxa_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Chat con un JUXA personalizado"""
    body = await request.json()
    message = body.get("message", "")
    
    if not message:
        raise HTTPException(400, "Mensaje vacío")
    
    balance = user.get("tokens_balance", 0)
    if balance < 10:
        raise HTTPException(400, "Tokens insuficientes")
    
    # Buscar JUXA
    juxa = await db.juxa_personalizados.find_one({"juxa_id": juxa_id}, {"_id": 0})
    
    # JUXA del sistema
    system_prompts = {
        "juxa_civil": "Eres JUXA Civil, especialista en derecho civil mexicano. Dominas contratos, obligaciones, propiedad, sucesiones y familia.",
        "juxa_penal": "Eres JUXA Penal, experto en derecho penal mexicano. Dominas el sistema acusatorio, defensa, delitos y procedimientos.",
        "juxa_laboral": "Eres JUXA Laboral, especialista en derecho del trabajo. Dominas despidos, prestaciones, contratos laborales y procedimientos.",
        "juxa_fiscal": "Eres JUXA Fiscal, experto en derecho tributario. Dominas ISR, IVA, auditorías, devoluciones y procedimientos fiscales.",
        "juxa_mercantil": "Eres JUXA Mercantil, especialista en derecho comercial. Dominas sociedades, títulos de crédito, quiebras y contratos mercantiles.",
        "juxa_amparo": "Eres JUXA Amparista, experto en juicio de amparo. Dominas amparo directo, indirecto, suspensión y jurisprudencia constitucional."
    }
    
    if juxa_id in system_prompts:
        custom_prompt = system_prompts[juxa_id]
    elif juxa:
        custom_prompt = juxa.get("system_prompt", "Eres un asistente legal experto.")
    else:
        raise HTTPException(404, "JUXA no encontrado")
    
    full_prompt = JUXA_MASTER_SYSTEM_PROMPT + "\n\n" + custom_prompt
    
    try:
        llm = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"juxa_{juxa_id}_{uuid.uuid4().hex[:6]}",
            system_message=full_prompt
        ).with_model("gemini", "gemini-3-flash-preview")
        
        response = str(await llm.send_message(UserMessage(text=message)))
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"tokens_balance": -10}})
        
        # Incrementar uso
        if juxa:
            await db.juxa_personalizados.update_one({"juxa_id": juxa_id}, {"$inc": {"uses": 1}})
        
        return {"response": response, "juxa_id": juxa_id, "tokens_used": 10}
    except Exception as e:
        logger.error(f"JUXA chat error: {e}")
        raise HTTPException(500, "Error al procesar")

# ===== PERFIL PERSONALIZADO =====
class UserPreferencesUpdate(BaseModel):
    specialty: Optional[str] = None
    experience_years: Optional[int] = None
    practice_areas: Optional[List[str]] = None
    response_style: Optional[str] = None  # formal, didactico, tecnico
    preferred_sources: Optional[List[str]] = None

@api_router.get("/profile/preferences")
async def get_user_preferences(user: dict = Depends(get_current_user)):
    """Obtener preferencias del usuario para personalización"""
    prefs = await db.user_preferences.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not prefs:
        prefs = {
            "user_id": user["user_id"],
            "specialty": None,
            "experience_years": 0,
            "practice_areas": [],
            "response_style": "formal",
            "preferred_sources": ["SCJN", "DOF"],
            "onboarding_complete": False
        }
    return prefs

@api_router.put("/profile/preferences")
async def update_user_preferences(data: UserPreferencesUpdate, user: dict = Depends(get_current_user)):
    """Actualizar preferencias del usuario"""
    update = {k: v for k, v in data.dict().items() if v is not None}
    update["onboarding_complete"] = True
    
    await db.user_preferences.update_one(
        {"user_id": user["user_id"]},
        {"$set": update},
        upsert=True
    )
    
    # También actualizar en users
    if data.specialty:
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"specialty": data.specialty, "experience_years": data.experience_years}}
        )
    
    return {"updated": True}

# ===== FILE UPLOAD =====
@api_router.post("/upload")
async def upload_file(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    contents = await file.read()
    encoded = base64.b64encode(contents).decode("utf-8")
    return {"filename": file.filename, "data": encoded, "size": len(contents)}

# ===== HEALTH =====
@api_router.get("/")
async def root():
    return {"message": "JUXA Ecosystem API", "status": "ok", "version": "2.0"}

app.include_router(api_router)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
