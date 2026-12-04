"""URL routing for authentication and user identity endpoints."""

from django.urls import path

from users.views import (
    CsrfTokenAPIView,
    LoginAPIView,
    LogoutAPIView,
    MeAPIView,
    RefreshTokenView,
    RegisterAPIView,
)

app_name = "users"

urlpatterns = [
    path("csrf/", CsrfTokenAPIView.as_view(), name="auth-csrf"),
    path("register/", RegisterAPIView.as_view(), name="auth-register"),
    path("login/", LoginAPIView.as_view(), name="auth-login"),
    path("token/refresh/", RefreshTokenView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutAPIView.as_view(), name="auth-logout"),
    path("me/", MeAPIView.as_view(), name="auth-me"),
]
