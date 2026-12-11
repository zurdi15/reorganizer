"""Login por OpenID Connect sobre una cookie de sesión firmada.

Es opcional: sin RG_OIDC_ISSUER la app sigue abierta, como siempre. Con él,
todo /api (WebSocket incluido) exige sesión; solo quedan fuera la salud (la
usan las sondas) y las rutas del propio login. La SPA es pública: no lleva
datos y tiene que cargar para poder ofrecer el botón.
"""

import logging

import httpx
from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, RedirectResponse
from joserfc.errors import JoseError
from starlette.types import ASGIApp, Receive, Scope, Send

from .config import Settings

logger = logging.getLogger("app.auth")

API_ROOT = "/api/"
PUBLIC_PATHS = ("/api/v1/health",)
AUTH_PREFIX = "/api/v1/auth/"
CALLBACK_PATH = "/api/v1/auth/callback"
# código de cierre de WebSocket del rango privado, calcado del 401
WS_UNAUTHORIZED = 4401


class RequireSession:
    """Middleware ASGI y no dependencia de router: un endpoint nuevo nace
    protegido sin que nadie tenga que acordarse, y cubre también los
    WebSocket. Tiene que ir DENTRO de SessionMiddleware."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket") or self._allowed(scope):
            await self.app(scope, receive, send)
        elif scope["type"] == "websocket":
            await send({"type": "websocket.close", "code": WS_UNAUTHORIZED})
        else:
            response = JSONResponse(status_code=401, content={"detail": "not_authenticated"})
            await response(scope, receive, send)

    @staticmethod
    def _allowed(scope: Scope) -> bool:
        path = scope["path"].removeprefix(scope.get("root_path", ""))
        if not path.startswith(API_ROOT):
            return True
        if path in PUBLIC_PATHS or path.startswith(AUTH_PREFIX):
            return True
        return bool(scope["session"].get("user"))


def create_auth_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/auth", tags=["auth"])

    @router.get("/me")
    def me(request: Request) -> dict:
        if not settings.auth_enabled:
            return {"enabled": False, "user": None}
        return {"enabled": True, "user": request.session.get("user")}

    if not settings.auth_enabled:
        return router

    oauth = OAuth()
    sso = oauth.register(
        name="sso",
        client_id=settings.oidc_client_id,
        client_secret=settings.oidc_client_secret,
        server_metadata_url=f"{settings.oidc_issuer.rstrip('/')}/.well-known/openid-configuration",
        client_kwargs={"scope": "openid profile", "code_challenge_method": "S256"},
    )

    @router.get("/login")
    async def login(request: Request):
        try:
            return await sso.authorize_redirect(
                request, f"{settings.public_url.rstrip('/')}{CALLBACK_PATH}"
            )
        except (httpx.HTTPError, OAuthError) as error:
            logger.warning("proveedor OIDC no disponible: %s", error)
            return RedirectResponse("/?sso=failed")

    @router.get("/callback")
    async def callback(request: Request):
        try:
            token = await sso.authorize_access_token(request)
            profile = await sso.userinfo(token=token)
        except (httpx.HTTPError, OAuthError, JoseError) as error:
            logger.warning("login OIDC fallido: %s", error)
            return RedirectResponse("/?sso=failed")
        request.session.clear()
        request.session["user"] = str(profile.get("preferred_username") or profile["sub"])
        return RedirectResponse("/")

    @router.post("/logout")
    def logout(request: Request) -> dict:
        request.session.clear()
        return {"redirect": settings.oidc_logout_url or None}

    return router
