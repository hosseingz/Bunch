import uuid

from django.conf import settings
from django.db import models


class ProjectStatus(models.TextChoices):
    """Lifecycle statuses for a project."""

    ACTIVE = "ACTIVE", "Active"
    COMPLETED = "COMPLETED", "Completed"
    ARCHIVED = "ARCHIVED", "Archived"


class ProjectAccent(models.TextChoices):
    """UI accent color choices for a project."""

    YELLOW = "yellow", "Yellow"
    PINK = "pink", "Pink"
    TEAL = "teal", "Teal"
    ORANGE = "orange", "Orange"
    BLUE = "blue", "Blue"


class ProjectRole(models.TextChoices):
    """Membership roles within a project."""

    MANAGER = "Manager", "Manager"
    DEVELOPER = "Developer", "Developer"
    VIEWER = "Viewer", "Viewer"


class Project(models.Model):
    """Core project entity owned by a user with timeline and visual metadata."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_projects",
    )
    title = models.CharField(max_length=150)
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(
        max_length=16,
        choices=ProjectStatus.choices,
        default=ProjectStatus.ACTIVE,
        db_index=True,
    )
    accent_color = models.CharField(
        max_length=16,
        choices=ProjectAccent.choices,
        default=ProjectAccent.YELLOW,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "projects"
        ordering = ["-created_at"]
        verbose_name = "Project"
        verbose_name_plural = "Projects"
        constraints = [
            models.CheckConstraint(
                check=models.Q(end_date__gte=models.F("start_date")),
                name="project_end_date_gte_start_date",
            ),
        ]

    def __str__(self) -> str:
        return self.title


class ProjectMember(models.Model):
    """Project membership linking users to projects with an assigned role."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_memberships",
    )
    role = models.CharField(
        max_length=16,
        choices=ProjectRole.choices,
        default=ProjectRole.DEVELOPER,
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "project_members"
        ordering = ["joined_at"]
        verbose_name = "Project Member"
        verbose_name_plural = "Project Members"
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user"],
                name="unique_project_member",
            ),
        ]
        indexes = [
            models.Index(
                fields=["user", "project"],
                name="idx_member_user_project",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user} - {self.project} ({self.role})"
