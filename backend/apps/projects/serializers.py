"""Serializers for projects, project memberships, and member user summaries."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from rest_framework import serializers

from projects.models import Project, ProjectAccent, ProjectMember, ProjectRole, ProjectStatus

User = get_user_model()


class ProjectMemberUserSerializer(serializers.ModelSerializer):
    """Read-only user summary nested inside a project membership item."""

    id = serializers.UUIDField(read_only=True)
    full_name = serializers.SerializerMethodField()
    job_title = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "is_active",
            "created_at",
            "full_name",
            "job_title",
            "avatar_url",
        )
        read_only_fields = fields

    def _get_profile(self, obj):
        """Safely retrieve 1:1 UserProfile without raising if absent."""
        try:
            return obj.profile
        except ObjectDoesNotExist:
            return None

    def get_full_name(self, obj) -> str:
        profile = self._get_profile(obj)
        return profile.full_name if profile is not None else ""

    def get_job_title(self, obj) -> str:
        profile = self._get_profile(obj)
        return profile.job_title if profile is not None else ""

    def get_avatar_url(self, obj) -> str:
        profile = self._get_profile(obj)
        return profile.avatar_url if profile is not None else ""


class ProjectMemberItemSerializer(serializers.ModelSerializer):
    """Read-only project membership serializer with nested user profile summary."""

    membership_id = serializers.UUIDField(source="id", read_only=True)
    user = ProjectMemberUserSerializer(read_only=True)

    class Meta:
        model = ProjectMember
        fields = ("membership_id", "role", "joined_at", "user")
        read_only_fields = fields


class ProjectSummarySerializer(serializers.ModelSerializer):
    """Read-only project summary serializer with prefetched memberships and Phase 2 metric placeholders."""

    id = serializers.UUIDField(read_only=True)
    owner_id = serializers.UUIDField(read_only=True)
    completion_pct = serializers.SerializerMethodField()
    total_hours = serializers.SerializerMethodField()
    total_tasks = serializers.SerializerMethodField()
    done_tasks = serializers.SerializerMethodField()
    open_tasks = serializers.SerializerMethodField()
    role_summary_label = serializers.SerializerMethodField()
    members = ProjectMemberItemSerializer(source="memberships", many=True, read_only=True)

    class Meta:
        model = Project
        fields = (
            "id",
            "owner_id",
            "title",
            "start_date",
            "end_date",
            "status",
            "accent_color",
            "created_at",
            "completion_pct",
            "total_hours",
            "total_tasks",
            "done_tasks",
            "open_tasks",
            "role_summary_label",
            "members",
        )
        read_only_fields = fields

    def get_completion_pct(self, obj: Project) -> int:
        return 0

    def get_total_hours(self, obj: Project) -> int:
        return 0

    def get_total_tasks(self, obj: Project) -> int:
        return 0

    def get_done_tasks(self, obj: Project) -> int:
        return 0

    def get_open_tasks(self, obj: Project) -> int:
        return 0

    def get_role_summary_label(self, obj: Project) -> str:
        """Compute member/manager summary string from prefetched memberships."""
        memberships = list(obj.memberships.all())
        total_members = len(memberships)
        manager_count = sum(1 for member in memberships if member.role == ProjectRole.MANAGER)
        member_label = "Member" if total_members == 1 else "Members"
        manager_label = "Manager" if manager_count == 1 else "Managers"
        return f"{total_members} {member_label} • {manager_count} {manager_label}"


class ProjectCreateSerializer(serializers.Serializer):
    """Validates project creation input and atomically creates Project + Manager membership."""

    title = serializers.CharField(
        max_length=150,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    start_date = serializers.DateField(required=True)
    end_date = serializers.DateField(required=True)
    status = serializers.ChoiceField(
        choices=ProjectStatus.choices,
        required=False,
        default=ProjectStatus.ACTIVE,
    )
    accent_color = serializers.ChoiceField(
        choices=ProjectAccent.choices,
        required=False,
        default=ProjectAccent.YELLOW,
    )

    def validate(self, attrs: dict) -> dict:
        """Ensure end_date is on or after start_date."""
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError(
                {"end_date": ["End date must be on or after start date."]}
            )
        return attrs

    def create(self, validated_data: dict) -> Project:
        """Create the Project and assign the creator as Manager inside an atomic transaction."""
        owner = self.context["request"].user
        with transaction.atomic():
            project = Project.objects.create(
                owner=owner,
                title=validated_data["title"],
                start_date=validated_data["start_date"],
                end_date=validated_data["end_date"],
                status=validated_data["status"],
                accent_color=validated_data["accent_color"],
            )
            ProjectMember.objects.create(
                project=project,
                user=owner,
                role=ProjectRole.MANAGER,
            )
        return project


class ProjectMemberCreateSerializer(serializers.Serializer):
    """Validates adding an existing user to a project with a given role."""

    email = serializers.EmailField(max_length=255, required=True)
    role = serializers.ChoiceField(choices=ProjectRole.choices, required=True)

    def validate_email(self, value: str) -> str:
        """Normalize email and resolve an existing User (with profile preloaded)."""
        normalized = value.strip().lower()
        user = User.objects.select_related("profile").filter(email__iexact=normalized).first()
        if user is None:
            raise serializers.ValidationError("No user found with this email address.")

        project = self.context["project"]
        if ProjectMember.objects.filter(project=project, user=user).exists():
            raise serializers.ValidationError("User is already a member of this project.")

        self._resolved_user = user
        return normalized

    def create(self, validated_data: dict) -> ProjectMember:
        """Create the ProjectMember record atomically."""
        project = self.context["project"]
        user = self._resolved_user
        with transaction.atomic():
            membership = ProjectMember.objects.create(
                project=project,
                user=user,
                role=validated_data["role"],
            )
        membership.user = user
        return membership


class ProjectMemberUpdateSerializer(serializers.Serializer):
    """Validates updating a project member's role."""

    role = serializers.ChoiceField(choices=ProjectRole.choices, required=True)
