"""
Authentication Views & Secure Cookie Management for Django REST Framework.

Implements:
1. Two-token HttpOnly cookie strategy ('pod_access_token' & 'pod_refresh_token') on Path=/.
2. Zero token exposure to client JavaScript (no tokens in JSON response bodies).
3. Stateful Refresh Token Rotation (RTR) with Redis jti blacklisting & reuse detection.
4. Deterministic session eviction via Max-Age=0 and past Expires cookie headers.
5. Explicit CSRF verification via CookieCSRFProtectedMixin on all cookie-consuming/minting endpoints.
"""

from __future__ import annotations

import datetime
import logging
import secrets
import uuid
from typing import Any, Optional

import jwt
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import AbstractBaseUser
from django.core.cache import cache
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from users.authentication import enforce_csrf
from users.serializers import RegisterSerializer, UserMeSerializer

logger = logging.getLogger(__name__)
User = get_user_model()

ACCESS_COOKIE_NAME = "pod_access_token"
REFRESH_COOKIE_NAME = "pod_refresh_token"
ACCESS_TOKEN_LIFETIME = getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME_SECONDS", 900)
REFRESH_TOKEN_LIFETIME = getattr(settings, "AUTH_REFRESH_TOKEN_LIFETIME_SECONDS", 604800)
COOKIE_PATH = getattr(settings, "AUTH_COOKIE_PATH", "/")
JWT_ALGORITHM = getattr(settings, "JWT_ALGORITHM", "HS256")


def get_jwt_signing_key() -> str:
    """Retrieves the dedicated JWT signing key. Reusing SECRET_KEY is strictly prohibited."""
    key = getattr(settings, "JWT_SIGNING_KEY", "")
    if not key:
        logger.critical("FATAL: JWT_SIGNING_KEY is unconfigured. Never use Django core SECRET_KEY.")
        raise exceptions.AuthenticationFailed(
            detail={"detail": "Server security configuration error.", "code": "server_misconfigured"},
            code="server_misconfigured",
        )
    return key


def create_jwt_token(user: AbstractBaseUser, token_type: str, lifetime_seconds: int) -> str:
    """Creates a signed JWT with unique jti, string UUID user_id, and dedicated signing key."""
    now = datetime.datetime.now(datetime.timezone.utc)
    signing_key = get_jwt_signing_key()
    payload = {
        "user_id": str(user.pk),
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int((now + datetime.timedelta(seconds=lifetime_seconds)).timestamp()),
        "jti": secrets.token_hex(16),
    }
    return jwt.encode(payload, signing_key, algorithm=JWT_ALGORITHM)


def issue_token_pair(user: AbstractBaseUser) -> tuple[str, str]:
    """Generates an (access_token, refresh_token) pair for the authenticated user."""
    access_token = create_jwt_token(user, "access", ACCESS_TOKEN_LIFETIME)
    refresh_token = create_jwt_token(user, "refresh", REFRESH_TOKEN_LIFETIME)
    return access_token, refresh_token


def get_cookie_secure() -> bool:
    """Returns whether auth cookies must carry the Secure flag from settings.COOKIE_SECURE."""
    return getattr(settings, "COOKIE_SECURE", not getattr(settings, "DEBUG", False))


def set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: Optional[str] = None,
) -> Response:
    """Attaches HttpOnly auth cookies to the outgoing DRF Response on Path=/."""
    secure_flag = get_cookie_secure()

    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=ACCESS_TOKEN_LIFETIME,
        httponly=True,
        secure=secure_flag,
        samesite="Lax",
        path=COOKIE_PATH,
    )

    if refresh_token is not None:
        response.set_cookie(
            key=REFRESH_COOKIE_NAME,
            value=refresh_token,
            max_age=REFRESH_TOKEN_LIFETIME,
            httponly=True,
            secure=secure_flag,
            samesite="Lax",
            path=COOKIE_PATH,
        )

    return response


def clear_auth_cookies(response: Response) -> Response:
    """Evicts authentication cookies deterministically on Path=/ using Max-Age=0 and past Expires."""
    secure_flag = get_cookie_secure()

    for cookie_name in (ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME):
        response.delete_cookie(
            key=cookie_name,
            path=COOKIE_PATH,
            samesite="Lax",
        )
        response.set_cookie(
            key=cookie_name,
            value="",
            max_age=0,
            expires="Thu, 01 Jan 1970 00:00:00 GMT",
            httponly=True,
            secure=secure_flag,
            samesite="Lax",
            path=COOKIE_PATH,
        )

    return response


def _blacklist_token_if_valid(raw_token: Optional[str], reason: str, default_lifetime: int) -> None:
    """Decodes a JWT signature (ignoring expiration) and blacklists its jti in Redis."""
    if not raw_token:
        return
    signing_key = getattr(settings, "JWT_SIGNING_KEY", "")
    if not signing_key:
        return
    try:
        payload = jwt.decode(
            raw_token,
            signing_key,
            algorithms=[JWT_ALGORITHM],
            options={"verify_exp": False, "verify_signature": True},
        )
        jti = payload.get("jti")
        if jti:
            now_ts = datetime.datetime.now(datetime.timezone.utc).timestamp()
            exp_ts = payload.get("exp", now_ts + default_lifetime)
            remaining_ttl = max(int(exp_ts - now_ts), 60)
            cache.set(f"jwt:blacklist:{jti}", reason, timeout=remaining_ttl)
            logger.info("Blacklisted token jti=%s (%s).", jti, reason)
    except Exception as exc:
        logger.debug("Could not decode token during %s blacklisting: %s", reason, exc)


class CookieCSRFProtectedMixin:
    """
    Enforces double-submit CSRF verification on cookie-consuming or cookie-minting endpoints.
    Required because DRF APIView.as_view() is marked csrf_exempt by design.
    """

    def initial(self, request: Request, *args: Any, **kwargs: Any) -> None:
        super().initial(request, *args, **kwargs)
        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            enforce_csrf(request)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfTokenAPIView(APIView):
    """Bootstraps the Django csrftoken cookie for Single Page Applications."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response({"detail": "CSRF cookie set."}, status=status.HTTP_200_OK)


class RegisterAPIView(CookieCSRFProtectedMixin, APIView):
    """Creates a new User + UserProfile and sets dual HttpOnly auth cookies."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        access_token, refresh_token = issue_token_pair(user)
        response = Response(UserMeSerializer(user).data, status=status.HTTP_201_CREATED)
        return set_auth_cookies(response, access_token, refresh_token)


class LoginAPIView(CookieCSRFProtectedMixin, APIView):
    """Authenticates email/password credentials and sets dual HttpOnly cookies."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        raw_email = request.data.get("email")
        password = request.data.get("password")
        email = raw_email.strip().lower() if isinstance(raw_email, str) else ""

        if not email or not password:
            return Response(
                {"detail": "Email and password are required.", "code": "missing_credentials"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(request, username=email, password=password)
        if user is None or not user.is_active:
            return Response(
                {"detail": "Invalid email or password.", "code": "invalid_credentials"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.select_related("profile").get(pk=user.pk)
        access_token, refresh_token = issue_token_pair(user)
        response = Response(UserMeSerializer(user).data, status=status.HTTP_200_OK)
        return set_auth_cookies(response, access_token, refresh_token)


class RefreshTokenView(CookieCSRFProtectedMixin, APIView):
    """
    Performs silent background token refresh with stateful Refresh Token Rotation (RTR)
    and token reuse detection.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_refresh"

    def post(self, request: Request) -> Response:
        refresh_raw = request.COOKIES.get(REFRESH_COOKIE_NAME)

        if not refresh_raw:
            response = Response(
                {"detail": "Refresh cookie missing.", "code": "refresh_cookie_missing"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        signing_key = get_jwt_signing_key()

        try:
            payload = jwt.decode(
                refresh_raw,
                signing_key,
                algorithms=[JWT_ALGORITHM],
                options={"verify_exp": True, "verify_signature": True},
            )
        except jwt.ExpiredSignatureError:
            logger.info("Provided refresh token has expired.")
            response = Response(
                {"detail": "Session expired; please log in again.", "code": "session_expired"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)
        except jwt.InvalidTokenError:
            logger.warning("Invalid refresh token signature presented.")
            response = Response(
                {"detail": "Invalid refresh token.", "code": "invalid_token"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        if payload.get("type") != "refresh":
            response = Response(
                {"detail": "Provided token is not a refresh token.", "code": "invalid_token_type"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        jti = payload.get("jti")
        if not jti:
            logger.warning("Refresh token lacks required 'jti' identifier.")
            response = Response(
                {"detail": "Malformed token payload.", "code": "token_malformed"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        user_id = payload.get("user_id") or payload.get("sub")
        if not user_id:
            response = Response(
                {"detail": "Malformed token payload.", "code": "token_malformed"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        try:
            uuid.UUID(str(user_id))
        except (ValueError, TypeError):
            response = Response(
                {"detail": "Malformed token payload.", "code": "token_malformed"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        if cache.get(f"jwt:blacklist:{jti}"):
            logger.critical(
                "SECURITY ALERT: Refresh token reuse detected! jti=%s for user_id=%s. Revoking session family.",
                jti,
                user_id,
            )
            cache.set(f"jwt:user_revoked:{user_id}", True, timeout=REFRESH_TOKEN_LIFETIME)
            response = Response(
                {"detail": "Token reuse detected. All active sessions invalidated.", "code": "token_reuse_detected"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        if cache.get(f"jwt:user_revoked:{user_id}"):
            logger.warning("Revoked user session attempted token refresh: user_id=%s", user_id)
            response = Response(
                {"detail": "Session has been terminated. Please log in again.", "code": "session_terminated"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None:
            response = Response(
                {"detail": "User associated with token is invalid or inactive.", "code": "user_inactive"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            return clear_auth_cookies(response)

        now_ts = datetime.datetime.now(datetime.timezone.utc).timestamp()
        exp_ts = payload.get("exp", now_ts + REFRESH_TOKEN_LIFETIME)
        remaining_ttl = max(int(exp_ts - now_ts), 60)
        cache.set(f"jwt:blacklist:{jti}", "rotated", timeout=remaining_ttl)

        new_access_token, new_refresh_token = issue_token_pair(user)
        response = Response({"detail": "Token refreshed."}, status=status.HTTP_200_OK)
        return set_auth_cookies(response, new_access_token, new_refresh_token)


class LogoutAPIView(CookieCSRFProtectedMixin, APIView):
    """Clears HttpOnly auth cookies and blacklists active access & refresh jtis in Redis."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        _blacklist_token_if_valid(
            request.COOKIES.get(ACCESS_COOKIE_NAME),
            reason="logout",
            default_lifetime=ACCESS_TOKEN_LIFETIME,
        )
        _blacklist_token_if_valid(
            request.COOKIES.get(REFRESH_COOKIE_NAME),
            reason="logout",
            default_lifetime=REFRESH_TOKEN_LIFETIME,
        )

        response = Response({"detail": "Logged out."}, status=status.HTTP_200_OK)
        return clear_auth_cookies(response)


class MeAPIView(APIView):
    """Returns the authenticated user's profile and identity metadata."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        user = User.objects.select_related("profile").get(pk=request.user.pk)
        return Response(UserMeSerializer(user).data, status=status.HTTP_200_OK)
