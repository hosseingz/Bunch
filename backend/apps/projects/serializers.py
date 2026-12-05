"""Serializers for projects, project memberships, and member user summaries."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from rest_framework import serializers

from projects.models import (
    Project,
    ProjectAccent,
    ProjectMember,
    ProjectRole,
    ProjectStatus,
    Tag,
    TagColor,
    Task,
    TaskChecklistItem,
    TaskStatus,
    WorkLog,
)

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
        total = self.get_total_tasks(obj)
        if total == 0:
            return 0
        done = self.get_done_tasks(obj)
        return round((done / total) * 100)

    def get_total_hours(self, obj: Project) -> float:
        annotated = getattr(obj, "_total_hours", None)
        if annotated is not None:
            return round(float(annotated), 1)
        return 0

    def get_total_tasks(self, obj: Project) -> int:
        annotated = getattr(obj, "_total_tasks", None)
        if annotated is not None:
            return int(annotated)
        return 0

    def get_done_tasks(self, obj: Project) -> int:
        annotated = getattr(obj, "_done_tasks", None)
        if annotated is not None:
            return int(annotated)
        return 0

    def get_open_tasks(self, obj: Project) -> int:
        return max(0, self.get_total_tasks(obj) - self.get_done_tasks(obj))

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


class TagSerializer(serializers.ModelSerializer):
    """Read-only tag serializer."""

    id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Tag
        fields = ("id", "name", "color")
        read_only_fields = fields


class TaskAssigneeSerializer(serializers.ModelSerializer):
    """Read-only assignee summary nested on task cards and task details."""

    id = serializers.UUIDField(read_only=True)
    full_name = serializers.SerializerMethodField()
    job_title = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "email", "is_active", "created_at", "full_name", "job_title", "avatar_url")
        read_only_fields = fields

    def _get_profile(self, obj):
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


class TaskChecklistItemSerializer(serializers.ModelSerializer):
    """Read-only serializer for task checklist items."""

    id = serializers.UUIDField(read_only=True)
    task_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = TaskChecklistItem
        fields = ("id", "task_id", "label", "is_completed")
        read_only_fields = fields


class WorkLogSerializer(serializers.ModelSerializer):
    """Read-only serializer for work logs with author display names."""

    id = serializers.UUIDField(read_only=True)
    task_id = serializers.UUIDField(read_only=True)
    user_id = serializers.UUIDField(read_only=True)
    hours = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    author_first_name = serializers.SerializerMethodField()

    class Meta:
        model = WorkLog
        fields = (
            "id",
            "task_id",
            "user_id",
            "hours",
            "logged_date",
            "note",
            "author_name",
            "author_first_name",
        )
        read_only_fields = fields

    def get_hours(self, obj: WorkLog) -> float:
        return round(float(obj.hours), 2)

    def _get_author_full_name(self, obj: WorkLog) -> str:
        try:
            full_name = obj.user.profile.full_name
            if full_name:
                return full_name
        except ObjectDoesNotExist:
            pass
        return obj.user.email

    def get_author_name(self, obj: WorkLog) -> str:
        return self._get_author_full_name(obj)

    def get_author_first_name(self, obj: WorkLog) -> str:
        full_name = self._get_author_full_name(obj)
        return full_name.split(" ")[0] if " " in full_name else full_name.split("@")[0]


class SubtaskSerializer(serializers.ModelSerializer):
    """Compact serializer for child subtasks inside TaskDetailSerializer."""

    id = serializers.UUIDField(read_only=True)
    project_id = serializers.UUIDField(read_only=True)
    parent_task_id = serializers.UUIDField(read_only=True)
    assignee_id = serializers.UUIDField(read_only=True, allow_null=True)

    class Meta:
        model = Task
        fields = (
            "id",
            "code",
            "project_id",
            "parent_task_id",
            "assignee_id",
            "title",
            "priority",
            "status",
            "due_date",
        )
        read_only_fields = fields


class TaskCardSerializer(serializers.ModelSerializer):
    """Read-only Kanban task card serializer using prefetched relations."""

    id = serializers.UUIDField(read_only=True)
    project_id = serializers.UUIDField(read_only=True)
    parent_task_id = serializers.UUIDField(read_only=True, allow_null=True)
    assignee_id = serializers.UUIDField(read_only=True, allow_null=True)
    assignee = TaskAssigneeSerializer(read_only=True, allow_null=True)
    tags = TagSerializer(many=True, read_only=True)
    checklist_completed = serializers.SerializerMethodField()
    checklist_total = serializers.SerializerMethodField()
    subtasks_count = serializers.SerializerMethodField()
    total_logged_hours = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = (
            "id",
            "code",
            "project_id",
            "parent_task_id",
            "assignee_id",
            "title",
            "priority",
            "status",
            "due_date",
            "assignee",
            "tags",
            "checklist_completed",
            "checklist_total",
            "subtasks_count",
            "total_logged_hours",
        )
        read_only_fields = fields

    def get_checklist_completed(self, obj: Task) -> int:
        return sum(1 for item in obj.checklist_items.all() if item.is_completed)

    def get_checklist_total(self, obj: Task) -> int:
        return len(obj.checklist_items.all())

    def get_subtasks_count(self, obj: Task) -> int:
        return len(obj.subtasks.all())

    def get_total_logged_hours(self, obj: Task) -> float:
        return round(sum(float(log.hours) for log in obj.work_logs.all()), 2)


class TaskDetailSerializer(TaskCardSerializer):
    """Full task detail serializer for the Task Detail Drawer."""

    subtasks = SubtaskSerializer(many=True, read_only=True)
    checklist_items = TaskChecklistItemSerializer(many=True, read_only=True)
    work_logs = WorkLogSerializer(many=True, read_only=True)

    class Meta(TaskCardSerializer.Meta):
        fields = TaskCardSerializer.Meta.fields + (
            "subtasks",
            "checklist_items",
            "work_logs",
        )
        read_only_fields = fields


class TaskCreateSerializer(serializers.Serializer):
    """Validates task and subtask creation within an authorized project."""

    title = serializers.CharField(max_length=200, required=True, allow_blank=False, trim_whitespace=True)
    priority = serializers.IntegerField(min_value=1, max_value=5, required=False, default=3)
    status = serializers.ChoiceField(choices=TaskStatus.choices, required=False, default=TaskStatus.TO_DO)
    due_date = serializers.DateField(required=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    parent_task_id = serializers.UUIDField(required=False, allow_null=True, default=None)

    def validate_assignee_id(self, value):
        if value is None:
            return None
        project = self.context["project"]
        is_member = ProjectMember.objects.filter(project=project, user_id=value).exists()
        if not is_member:
            raise serializers.ValidationError("Assignee must be a member of this project.")
        return value

    def validate_parent_task_id(self, value):
        if value is None:
            return None
        project = self.context["project"]
        parent = Task.objects.filter(pk=value, project=project).first()
        if parent is None:
            raise serializers.ValidationError("Parent task not found in this project.")
        if parent.parent_task_id is not None:
            raise serializers.ValidationError("Subtasks cannot be nested under another subtask.")
        return value

    def create(self, validated_data: dict) -> Task:
        project = self.context["project"]
        with transaction.atomic():
            task = Task.objects.create(
                project=project,
                parent_task_id=validated_data.get("parent_task_id"),
                assignee_id=validated_data.get("assignee_id"),
                title=validated_data["title"],
                priority=validated_data["priority"],
                status=validated_data["status"],
                due_date=validated_data["due_date"],
            )
        return task


class TaskUpdateSerializer(serializers.Serializer):
    """Validates partial updates to a task (status, priority, title, due_date, assignee)."""

    title = serializers.CharField(max_length=200, required=False, allow_blank=False, trim_whitespace=True)
    priority = serializers.IntegerField(min_value=1, max_value=5, required=False)
    status = serializers.ChoiceField(choices=TaskStatus.choices, required=False)
    due_date = serializers.DateField(required=False)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_assignee_id(self, value):
        if value is None:
            return None
        project = self.context["project"]
        if not ProjectMember.objects.filter(project=project, user_id=value).exists():
            raise serializers.ValidationError("Assignee must be a member of this project.")
        return value


class ChecklistItemCreateSerializer(serializers.Serializer):
    """Validates adding a checklist item to a task."""

    label = serializers.CharField(max_length=255, required=True, allow_blank=False, trim_whitespace=True)


class ChecklistItemUpdateSerializer(serializers.Serializer):
    """Validates updating or toggling a checklist item."""

    is_completed = serializers.BooleanField(required=False)
    label = serializers.CharField(max_length=255, required=False, allow_blank=False, trim_whitespace=True)


class TaskTagAddSerializer(serializers.Serializer):
    """Validates and normalizes a tag name attached to a task."""

    name = serializers.CharField(max_length=50, required=True, allow_blank=False, trim_whitespace=True)

    def validate_name(self, value: str) -> str:
        normalized = value.strip().upper()
        if not normalized.startswith("#"):
            normalized = f"#{normalized}"
        if len(normalized) < 2:
            raise serializers.ValidationError("Tag name must contain at least one character.")
        if len(normalized) > 50:
            raise serializers.ValidationError("Tag name must be at most 50 characters.")
        return normalized


class WorkLogCreateSerializer(serializers.Serializer):
    """Validates logging work hours against a task."""

    hours = serializers.DecimalField(max_digits=4, decimal_places=2, required=True)
    logged_date = serializers.DateField(required=True)
    note = serializers.CharField(max_length=500, required=True, allow_blank=False, trim_whitespace=True)

    def validate_hours(self, value):
        if value <= 0 or value > 24:
            raise serializers.ValidationError("Hours must be greater than 0 and at most 24.")
        return value
