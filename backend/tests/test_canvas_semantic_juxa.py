"""
Test suite for JUXA OS Jurídico - Canvas, Semantic Analysis, JUXA Custom endpoints
Testing: /api/canvas/generate, /api/semantic/analyze, /api/juxa-custom, /api/juxa-custom/{id}/chat
         /api/canvas/edit, /api/legal/search
"""
import pytest
import requests
import os
import time

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://juxa-legal-os-1.preview.emergentagent.com').rstrip('/')

class TestAuth:
    """Authentication for testing - register or login test user"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get auth token for testing"""
        # Try to login first
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": "test_canvas@techlegal.io",
            "password": "test123456"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("session_token")
        
        # If login fails, register new user
        register_resp = requests.post(f"{BASE_URL}/api/auth/register", json={
            "name": "Test Canvas User",
            "email": "test_canvas@techlegal.io", 
            "password": "test123456"
        })
        
        if register_resp.status_code == 200:
            return register_resp.json().get("session_token")
        
        # Try login again after registration
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": "test_canvas@techlegal.io",
            "password": "test123456"
        })
        assert login_resp.status_code == 200, f"Failed to authenticate: {login_resp.text}"
        return login_resp.json().get("session_token")


class TestCanvasEndpoints(TestAuth):
    """Canvas mode endpoint tests"""
    
    def test_canvas_generate_demanda(self, auth_token):
        """Test /api/canvas/generate - Generate legal document content"""
        response = requests.post(
            f"{BASE_URL}/api/canvas/generate",
            json={
                "document_type": "demanda",
                "prompt": "Redacta una demanda civil por incumplimiento de contrato de arrendamiento",
                "context": ""
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Canvas generate failed: {response.status_code} - {response.text}"
        data = response.json()
        assert "content" in data, "Response missing 'content' field"
        assert len(data["content"]) > 100, "Generated content too short"
        assert "tokens_used" in data, "Response missing 'tokens_used' field"
        print(f"✓ Canvas generate (demanda): Generated {len(data['content'])} chars, used {data.get('tokens_used')} tokens")

    def test_canvas_generate_amparo(self, auth_token):
        """Test /api/canvas/generate - Generate amparo document"""
        response = requests.post(
            f"{BASE_URL}/api/canvas/generate",
            json={
                "document_type": "amparo",
                "prompt": "Redacta un amparo indirecto por violación al debido proceso en un procedimiento administrativo",
                "context": ""
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Canvas generate amparo failed: {response.status_code}"
        data = response.json()
        assert "content" in data
        assert len(data["content"]) > 50
        print(f"✓ Canvas generate (amparo): Generated {len(data['content'])} chars")

    def test_canvas_edit_expand(self, auth_token):
        """Test /api/canvas/edit - Expand selected text"""
        response = requests.post(
            f"{BASE_URL}/api/canvas/edit",
            json={
                "document_id": "temp",
                "selection_start": 0,
                "selection_end": 50,
                "action": "expand",
                "selected_text": "El demandado incumplió el contrato de arrendamiento",
                "context": "Demanda civil"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Canvas edit expand failed: {response.status_code}"
        data = response.json()
        assert "edited_text" in data, "Response missing 'edited_text' field"
        assert data.get("action") == "expand"
        print(f"✓ Canvas edit (expand): Generated expanded text ({len(data.get('edited_text', ''))} chars)")

    def test_canvas_edit_simplify(self, auth_token):
        """Test /api/canvas/edit - Simplify selected text"""
        response = requests.post(
            f"{BASE_URL}/api/canvas/edit",
            json={
                "document_id": "temp",
                "selection_start": 0,
                "selection_end": 100,
                "action": "simplify",
                "selected_text": "Por lo anteriormente expuesto y fundado, solicito respetuosamente a este H. Tribunal se sirva tener por presentada la presente demanda",
                "context": ""
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Canvas edit simplify failed: {response.status_code}"
        data = response.json()
        assert "edited_text" in data
        assert data.get("action") == "simplify"
        print(f"✓ Canvas edit (simplify): Generated simplified text")

    def test_canvas_edit_fundamentar(self, auth_token):
        """Test /api/canvas/edit - Add legal foundation"""
        response = requests.post(
            f"{BASE_URL}/api/canvas/edit",
            json={
                "document_id": "temp",
                "selection_start": 0,
                "selection_end": 50,
                "action": "fundamentar",
                "selected_text": "El arrendador tiene derecho a reclamar las rentas vencidas",
                "context": "Contrato de arrendamiento comercial"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Canvas edit fundamentar failed: {response.status_code}"
        data = response.json()
        assert "edited_text" in data
        assert data.get("action") == "fundamentar"
        print(f"✓ Canvas edit (fundamentar): Added legal foundation")


class TestSemanticAnalysis(TestAuth):
    """Semantic analysis endpoint tests"""
    
    def test_semantic_analyze_full(self, auth_token):
        """Test /api/semantic/analyze - Full semantic analysis"""
        test_text = """
        El contrato de arrendamiento fue celebrado el 15 de enero de 2024 entre María García 
        como arrendadora y Juan Pérez como arrendatario. El plazo del contrato es de un año 
        con una renta mensual de $15,000 pesos. El arrendatario dejó de pagar la renta a partir 
        del mes de agosto de 2024, acumulando un adeudo de 5 meses de renta vencida.
        """
        
        response = requests.post(
            f"{BASE_URL}/api/semantic/analyze",
            json={
                "text": test_text,
                "analysis_type": "full"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Semantic analyze failed: {response.status_code} - {response.text}"
        data = response.json()
        
        # Check required fields
        assert data.get("status") == "completado", "Analysis not completed"
        assert "tokens_used" in data, "Missing tokens_used"
        
        # Check analysis data
        if "resumen" in data:
            print(f"✓ Semantic analysis returned resumen: {data['resumen'][:100]}...")
        if "articulos_aplicables" in data:
            print(f"✓ Found {len(data['articulos_aplicables'])} applicable articles")
        if "nivel_riesgo" in data:
            print(f"✓ Risk level: {data['nivel_riesgo']}")
        if "areas_derecho" in data:
            print(f"✓ Legal areas: {data['areas_derecho']}")
        
        print(f"✓ Semantic analysis completed successfully")

    def test_semantic_analyze_empty_text(self, auth_token):
        """Test /api/semantic/analyze - Empty text should fail"""
        response = requests.post(
            f"{BASE_URL}/api/semantic/analyze",
            json={
                "text": "",
                "analysis_type": "full"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 400, "Empty text should return 400"
        print("✓ Semantic analysis correctly rejects empty text")


class TestJuxaCustom(TestAuth):
    """JUXA Personalizados endpoint tests"""
    
    def test_juxa_custom_list(self, auth_token):
        """Test /api/juxa-custom - List system and custom JUXAs"""
        response = requests.get(
            f"{BASE_URL}/api/juxa-custom",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"JUXA list failed: {response.status_code}"
        data = response.json()
        
        # Check structure
        assert "system" in data, "Response missing 'system' JUXAs"
        assert "custom" in data, "Response missing 'custom' JUXAs"
        
        # Check system JUXAs exist
        system_juxas = data.get("system", [])
        assert len(system_juxas) >= 6, f"Expected at least 6 system JUXAs, got {len(system_juxas)}"
        
        # Verify JUXA structure
        for juxa in system_juxas[:3]:
            assert "juxa_id" in juxa, "JUXA missing juxa_id"
            assert "name" in juxa, "JUXA missing name"
            assert "specialty" in juxa, "JUXA missing specialty"
        
        print(f"✓ JUXA list returned {len(system_juxas)} system JUXAs and {len(data.get('custom', []))} custom JUXAs")
        print(f"  System JUXAs: {[j['name'] for j in system_juxas]}")

    def test_juxa_custom_chat_civil(self, auth_token):
        """Test /api/juxa-custom/{id}/chat - Chat with JUXA Civil"""
        response = requests.post(
            f"{BASE_URL}/api/juxa-custom/juxa_civil/chat",
            json={
                "message": "¿Cuáles son los requisitos para demandar por incumplimiento de contrato?"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"JUXA chat failed: {response.status_code} - {response.text}"
        data = response.json()
        
        assert "response" in data, "Missing response field"
        assert len(data["response"]) > 50, "Response too short"
        assert data.get("juxa_id") == "juxa_civil"
        
        print(f"✓ JUXA Civil chat response: {data['response'][:150]}...")

    def test_juxa_custom_chat_penal(self, auth_token):
        """Test /api/juxa-custom/{id}/chat - Chat with JUXA Penal"""
        response = requests.post(
            f"{BASE_URL}/api/juxa-custom/juxa_penal/chat",
            json={
                "message": "¿Qué es la teoría del delito y cuáles son sus elementos?"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"JUXA Penal chat failed: {response.status_code}"
        data = response.json()
        
        assert "response" in data
        assert data.get("juxa_id") == "juxa_penal"
        print(f"✓ JUXA Penal chat response received ({len(data['response'])} chars)")

    def test_juxa_custom_chat_laboral(self, auth_token):
        """Test /api/juxa-custom/{id}/chat - Chat with JUXA Laboral"""
        response = requests.post(
            f"{BASE_URL}/api/juxa-custom/juxa_laboral/chat",
            json={
                "message": "¿Qué indemnización corresponde por despido injustificado?"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"JUXA Laboral chat failed: {response.status_code}"
        data = response.json()
        
        assert "response" in data
        print(f"✓ JUXA Laboral chat response received")

    def test_juxa_custom_not_found(self, auth_token):
        """Test /api/juxa-custom/{id}/chat - Non-existent JUXA returns 404"""
        response = requests.post(
            f"{BASE_URL}/api/juxa-custom/juxa_nonexistent/chat",
            json={
                "message": "Test message"
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 404, f"Expected 404 for non-existent JUXA, got {response.status_code}"
        print("✓ Non-existent JUXA correctly returns 404")


class TestLegalSearch(TestAuth):
    """Legal search endpoint tests"""
    
    def test_legal_search_all_sources(self, auth_token):
        """Test /api/legal/search - Search all legal sources"""
        response = requests.post(
            f"{BASE_URL}/api/legal/search",
            json={
                "query": "amparo directo procedencia",
                "source": "all",
                "limit": 5
            },
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200, f"Legal search failed: {response.status_code}"
        data = response.json()
        
        assert "query" in data, "Missing query field"
        assert "results" in data, "Missing results field"
        assert "sources_consulted" in data, "Missing sources_consulted field"
        
        print(f"✓ Legal search returned {len(data.get('results', []))} results")
        print(f"  Sources: {data.get('sources_consulted')}")
        
        if data.get("analysis"):
            print(f"  AI Analysis included: {data['analysis'][:100]}...")


class TestHealthAndAuth(TestAuth):
    """Basic health and auth tests"""
    
    def test_api_health(self):
        """Test API health endpoint"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "ok"
        print(f"✓ API health check: {data}")

    def test_tokens_balance(self, auth_token):
        """Test tokens balance after operations"""
        response = requests.get(
            f"{BASE_URL}/api/tokens/balance",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "balance" in data
        print(f"✓ Token balance: {data.get('balance')} tokens remaining")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
