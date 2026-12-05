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


class TaskStatus(models.TextChoices):
    """Kanban column statuses for a task."""

    TO_DO = "TO DO", "To Do"
    IN_PROGRESS = "IN PROGRESS", "In Progress"
    DONE = "DONE", "Done"


class TagColor(models.TextChoices):
    """UI pill color choices for a tag."""

    BLUE = "blue", "Blue"
    PINK = "pink", "Pink"
    YELLOW = "yellow", "Yellow"
    TEAL = "teal", "Teal"
    ORANGE = "orange", "Orange"


class Tag(models.Model):
    """Reusable tag entity for categorizing tasks."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=50, unique=True)
    color = models.CharField(
        max_length=16,
        choices=TagColor.choices,
        default=TagColor.BLUE,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tags"
        ordering = ["name"]
        verbose_name = "Tag"
        verbose_name_plural = "Tags"

    def __str__(self) -> str:
        return self.name


class Task(models.Model):
    """Task entity supporting self-referencing parent/subtask hierarchy."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=24, unique=True, blank=True)
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="tasks",
    )
    parent_task = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="subtasks",
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tasks",
    )
    title = models.CharField(max_length=200)
    priority = models.PositiveSmallIntegerField(default=3, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=TaskStatus.choices,
        default=TaskStatus.TO_DO,
        db_index=True,
    )
    due_date = models.DateField(db_index=True)
    tags = models.ManyToManyField(
        Tag,
        related_name="tasks",
        blank=True,
        db_table="task_tags",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "tasks"
        ordering = ["priority", "due_date", "-created_at"]
        verbose_name = "Task"
        verbose_name_plural = "Tasks"
        constraints = [
            models.CheckConstraint(
                check=models.Q(priority__gte=1, priority__lte=5),
                name="task_priority_range_1_5",
            ),
        ]
        indexes = [
            models.Index(
                fields=["project", "parent_task", "status"],
                name="idx_task_proj_parent_status",
            ),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self.code:
            self.code = f"TSK-{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.code} - {self.title}"


class TaskChecklistItem(models.Model):
    """Checklist item belonging to a task."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="checklist_items",
    )
    label = models.CharField(max_length=255)
    is_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "task_checklist"
        ordering = ["created_at"]
        verbose_name = "Task Checklist Item"
        verbose_name_plural = "Task Checklist Items"

    def __str__(self) -> str:
        return f"{self.task.code}: {self.label}"


class WorkLog(models.Model):
    """Logged work hours against a task by a project member."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="work_logs",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="work_logs",
    )
    hours = models.DecimalField(max_digits=4, decimal_places=2)
    logged_date = models.DateField(db_index=True)
    note = models.CharField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "work_logs"
        ordering = ["-logged_date", "-created_at"]
        verbose_name = "Work Log"
        verbose_name_plural = "Work Logs"
        constraints = [
            models.CheckConstraint(
                check=models.Q(hours__gt=0, hours__lte=24),
                name="worklog_hours_gt_0_lte_24",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.task.code} - {self.hours}h ({self.logged_date})"
