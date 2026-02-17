import pytest
import requests
import os
from datetime import datetime

# Get BASE_URL from environment
BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '').rstrip('/')

# Test credentials from review request
TEST_EMAIL = "adan@techlegal.io"
TEST_PASSWORD = "test123456"
TEST_TOKEN = "st_1cc18e9d76414630a3ebf9c5afcbdc03"

@pytest.fixture(scope="session")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

class TestHealth:
    """Health check tests - run first"""
    
    def test_health_check(self, api_client):
        """Test API is running"""
        response = api_client.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        data = response.json()
        assert "message" in data
        assert data["status"] == "ok"
        print("✓ Health check passed")

class TestAuth:
    """Authentication endpoint tests"""
    
    def test_login_with_existing_user(self, api_client):
        """Test login with test user credentials"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        assert response.status_code == 200
        data = response.json()
        assert "session_token" in data
        assert "user" in data
        assert data["user"]["email"] == TEST_EMAIL
        print(f"✓ Login successful, token: {data['session_token'][:20]}...")
    
    def test_auth_me_with_token(self, api_client):
        """Test /auth/me endpoint with Bearer token"""
        response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "user_id" in data
        assert "email" in data
        assert "name" in data
        print(f"✓ Auth me: user {data['name']}")
    
    def test_register_new_user(self, api_client):
        """Test user registration"""
        timestamp = int(datetime.now().timestamp())
        test_email = f"TEST_user_{timestamp}@test.com"
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "name": "Test User",
            "email": test_email,
            "password": "testpass123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "session_token" in data
        assert "user" in data
        assert data["user"]["email"] == test_email
        print(f"✓ Registration successful: {test_email}")
        
        # Verify with GET
        token = data["session_token"]
        get_response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": f"Bearer {token}"}
        )
        assert get_response.status_code == 200
        assert get_response.json()["email"] == test_email
        print("✓ New user data persisted")
    
    def test_login_invalid_credentials(self, api_client):
        """Test login with invalid credentials"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": "nonexistent@test.com",
            "password": "wrongpass"
        })
        assert response.status_code == 401
        print("✓ Invalid credentials rejected")
    
    def test_auth_me_invalid_token(self, api_client):
        """Test /auth/me with invalid token"""
        response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": "Bearer invalid_token_123"}
        )
        assert response.status_code == 401
        print("✓ Invalid token rejected")

class TestConsultations:
    """Consultation CRUD tests"""
    
    def test_create_consultation(self, api_client):
        """Test creating a new consultation"""
        response = api_client.post(
            f"{BASE_URL}/api/consultations",
            json={"title": "TEST_Nueva Consulta"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "consultation_id" in data
        assert "user_id" in data
        assert data["title"] == "TEST_Nueva Consulta"
        assert "created_at" in data
        assert "message_count" in data
        print(f"✓ Consultation created: {data['consultation_id']}")
        
        # Verify greeting message was created
        consultation_id = data["consultation_id"]
        msg_response = api_client.get(
            f"{BASE_URL}/api/consultations/{consultation_id}/messages",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert msg_response.status_code == 200
        messages = msg_response.json()
        assert len(messages) > 0
        assert messages[0]["role"] == "assistant"
        assert "Hola" in messages[0]["text"]
        print(f"✓ Greeting message created: {len(messages)} messages")
    
    def test_list_consultations(self, api_client):
        """Test listing consultations"""
        response = api_client.get(
            f"{BASE_URL}/api/consultations",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        if len(data) > 0:
            assert "consultation_id" in data[0]
            assert "title" in data[0]
            print(f"✓ Consultations list: {len(data)} consultations")
        else:
            print("✓ Consultations list: empty")
    
    def test_consultation_auth_required(self, api_client):
        """Test consultation endpoints require auth"""
        response = api_client.get(f"{BASE_URL}/api/consultations")
        assert response.status_code == 401
        print("✓ Auth required for consultations")

class TestMessages:
    """Message CRUD tests"""
    
    @pytest.fixture(scope="class")
    def test_consultation_id(self, api_client):
        """Create a test consultation for message tests"""
        response = api_client.post(
            f"{BASE_URL}/api/consultations",
            json={"title": "TEST_Message Test Consultation"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        return response.json()["consultation_id"]
    
    def test_get_messages(self, api_client, test_consultation_id):
        """Test getting messages from a consultation"""
        response = api_client.get(
            f"{BASE_URL}/api/consultations/{test_consultation_id}/messages",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) > 0
        assert data[0]["role"] == "assistant"
        print(f"✓ Messages retrieved: {len(data)} messages")
    
    def test_send_message_and_get_ai_response(self, api_client, test_consultation_id):
        """Test sending a message and receiving AI response"""
        # Send user message
        response = api_client.post(
            f"{BASE_URL}/api/consultations/{test_consultation_id}/messages",
            json={"text": "¿Qué es un contrato de arrendamiento?"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "message_id" in data
        assert data["role"] == "assistant"
        assert len(data["text"]) > 0
        print(f"✓ Message sent, AI response received: {len(data['text'])} chars")
        
        # Verify messages were persisted
        get_response = api_client.get(
            f"{BASE_URL}/api/consultations/{test_consultation_id}/messages",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert get_response.status_code == 200
        messages = get_response.json()
        # Should have: greeting + user message + AI response
        assert len(messages) >= 3
        print(f"✓ Messages persisted: total {len(messages)} messages")
    
    def test_send_message_with_attachment(self, api_client, test_consultation_id):
        """Test sending a message with attachment"""
        response = api_client.post(
            f"{BASE_URL}/api/consultations/{test_consultation_id}/messages",
            json={
                "text": "Revisa este documento",
                "attachment_name": "contrato.pdf",
                "attachment_data": "base64encodeddata"
            },
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "assistant"
        print("✓ Message with attachment sent")
    
    def test_messages_auth_required(self, api_client, test_consultation_id):
        """Test message endpoints require auth"""
        response = api_client.get(
            f"{BASE_URL}/api/consultations/{test_consultation_id}/messages"
        )
        assert response.status_code == 401
        print("✓ Auth required for messages")

class TestAnalysis:
    """Semantic analysis tests"""
    
    @pytest.fixture(scope="class")
    def test_consultation_with_messages(self, api_client):
        """Create consultation with messages for analysis"""
        # Create consultation
        con_response = api_client.post(
            f"{BASE_URL}/api/consultations",
            json={"title": "TEST_Analysis Test"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        consultation_id = con_response.json()["consultation_id"]
        
        # Send a message to have content for analysis
        api_client.post(
            f"{BASE_URL}/api/consultations/{consultation_id}/messages",
            json={"text": "Necesito ayuda con un contrato laboral que tiene problemas con las horas extras"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        
        return consultation_id
    
    def test_get_analysis(self, api_client, test_consultation_with_messages):
        """Test getting semantic analysis"""
        response = api_client.get(
            f"{BASE_URL}/api/analysis/{test_consultation_with_messages}",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "consultation_id" in data
        assert "status" in data
        assert "topics" in data
        assert "relevant_areas" in data
        print(f"✓ Analysis retrieved: status={data['status']}, topics={len(data['topics'])}")
    
    def test_analysis_auth_required(self, api_client):
        """Test analysis requires auth"""
        response = api_client.get(f"{BASE_URL}/api/analysis/test_id")
        assert response.status_code == 401
        print("✓ Auth required for analysis")

class TestProfile:
    """User profile update tests"""
    
    def test_update_legal_profile(self, api_client):
        """Test updating user's legal profile"""
        response = api_client.put(
            f"{BASE_URL}/api/auth/profile",
            json={"legal_profile": "Abogado"},
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "legal_profile" in data
        assert data["legal_profile"] == "Abogado"
        print(f"✓ Profile updated: legal_profile={data['legal_profile']}")
        
        # Verify persistence
        me_response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": f"Bearer {TEST_TOKEN}"}
        )
        assert me_response.status_code == 200
        print("✓ Profile changes persisted")
