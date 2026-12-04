"""Serializers for user identity, profile metadata, and registration."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from users.models import UserProfile

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    """Read-only user profile serializer (strictly excludes any billing/rate data)."""

    user_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = UserProfile
        fields = ("user_id", "full_name", "job_title", "avatar_url")
        read_only_fields = fields


class UserMeSerializer(serializers.ModelSerializer):
    """Authenticated user identity serializer for /auth/me/ and auth responses."""

    id = serializers.UUIDField(read_only=True)
    profile = UserProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = ("id", "email", "is_active", "created_at", "profile")
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    """Validates and creates a new User and 1:1 UserProfile atomically."""

    full_name = serializers.CharField(
        max_length=150,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    job_title = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
        default="",
        trim_whitespace=True,
    )
    email = serializers.EmailField(max_length=255, required=True)
    password = serializers.CharField(write_only=True, required=True, style={"input_type": "password"})
    confirm_password = serializers.CharField(write_only=True, required=True, style={"input_type": "password"})

    def validate_email(self, value: str) -> str:
        """Normalize email to lowercase and enforce case-insensitive uniqueness."""
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized

    def validate_password(self, value: str) -> str:
        """Validate password strength against Django's configured AUTH_PASSWORD_VALIDATORS."""
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate(self, attrs: dict) -> dict:
        """Ensure password and confirm_password match."""
        if attrs.get("password") != attrs.get("confirm_password"):
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        return attrs

    def create(self, validated_data: dict):
        """Create User and UserProfile inside an atomic database transaction."""
        full_name = validated_data["full_name"]
        job_title = validated_data.get("job_title", "")
        email = validated_data["email"]
        password = validated_data["password"]

        with transaction.atomic():
            user = User.objects.create_user(email=email, password=password)
            UserProfile.objects.create(
                user=user,
                full_name=full_name,
                job_title=job_title,
            )

        return User.objects.select_related("profile").get(pk=user.pk)
