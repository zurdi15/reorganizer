import pytest
from authlib.integrations.starlette_client import OAuthError, StarletteOAuth2App
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.websockets import WebSocketDisconnect

from app.config import Settings, get_settings
from app.main import create_app

OIDC_ENV = {
    "RG_OIDC_ISSUER": "https://sso.example.com",
    "RG_OIDC_CLIENT_ID": "reorganizer",
    "RG_OIDC_CLIENT_SECRET": "secreto",
    "RG_PUBLIC_URL": "https://reorganizer.example.com",
    "RG_SESSION_SECRET": "clave-de-pruebas",
}


@pytest.fixture
def secured(engine, monkeypatch):
    for key, value in OIDC_ENV.items():
        monkeypatch.setenv(key, value)
    get_settings.cache_clear()
    yield TestClient(create_app(engine=engine), base_url="https://testserver")
    monkeypatch.undo()
    get_settings.cache_clear()


def fake_provider(monkeypatch, error=None):
    async def authorize_access_token(self, request, **kwargs):
        if error:
            raise OAuthError(error=error)
        return {"access_token": "x"}

    async def userinfo(self, **kwargs):
        return {"sub": "abc", "preferred_username": "ana"}

    monkeypatch.setattr(StarletteOAuth2App, "authorize_access_token", authorize_access_token)
    monkeypatch.setattr(StarletteOAuth2App, "userinfo", userinfo)


def sign_in(client):
    return client.get("/api/v1/auth/callback?code=c&state=s", follow_redirects=False)


def test_sin_sso_la_api_sigue_abierta(app):
    client = TestClient(app)
    assert client.get("/api/v1/auth/me").json() == {"enabled": False, "user": None}
    assert client.get("/api/v1/settings").status_code == 200


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "/api/v1/settings"),
        ("get", "/api/v1/rules"),
        ("get", "/api/v1/jobs"),
        ("get", "/api/v1/input"),
        ("post", "/api/v1/uploads"),
        ("get", "/api/openapi.json"),
        ("get", "/api/docs"),
    ],
)
def test_con_sso_la_api_exige_sesion(secured, method, path):
    assert secured.request(method, path).status_code == 401


def test_la_salud_sigue_publica_para_las_sondas(secured):
    assert secured.get("/api/v1/health").status_code == 200


def test_el_websocket_exige_sesion(secured):
    with pytest.raises(WebSocketDisconnect) as closed:
        with secured.websocket_connect("/api/v1/ws"):
            pass
    assert closed.value.code == 4401


def test_tras_el_callback_se_entra_y_el_logout_cierra(secured, monkeypatch):
    fake_provider(monkeypatch)
    assert sign_in(secured).headers["location"] == "/"
    assert secured.get("/api/v1/auth/me").json() == {"enabled": True, "user": "ana"}
    assert secured.get("/api/v1/settings").status_code == 200
    with secured.websocket_connect("wss://testserver/api/v1/ws") as socket:
        assert socket.receive_json()
    assert secured.post("/api/v1/auth/logout").json() == {"redirect": None}
    assert secured.get("/api/v1/settings").status_code == 401


def test_un_error_del_proveedor_no_abre_sesion(secured, monkeypatch):
    fake_provider(monkeypatch, error="access_denied")
    assert sign_in(secured).headers["location"] == "/?sso=failed"
    assert secured.get("/api/v1/settings").status_code == 401


def test_una_cookie_inventada_no_vale(secured):
    secured.cookies.set("rg_session", "eyJ1c2VyIjoiYW5hIn0=.falsa.firma")
    assert secured.get("/api/v1/settings").status_code == 401


@pytest.mark.parametrize("missing", [k for k in OIDC_ENV if k != "RG_OIDC_ISSUER"])
def test_a_medio_configurar_no_arranca(monkeypatch, missing):
    for key, value in OIDC_ENV.items():
        monkeypatch.setenv(key, value)
    monkeypatch.delenv(missing)
    with pytest.raises(ValidationError, match=missing):
        Settings()
