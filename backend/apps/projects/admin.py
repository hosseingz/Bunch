from django.contrib import admin

from projects.models import Project, ProjectMember, Tag, Task, TaskChecklistItem, WorkLog


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    """Admin configuration for Project model."""

    list_display = (
        "title",
        "owner",
        "status",
        "accent_color",
        "start_date",
        "end_date",
        "created_at",
    )
    list_select_related = ("owner",)
    list_filter = ("status", "accent_color", "start_date", "end_date")
    search_fields = ("title", "owner__email")
    raw_id_fields = ("owner",)
    readonly_fields = ("id", "created_at", "updated_at")
    ordering = ("-created_at",)


@admin.register(ProjectMember)
class ProjectMemberAdmin(admin.ModelAdmin):
    """Admin configuration for ProjectMember model."""

    list_display = ("project", "user", "role", "joined_at")
    list_select_related = ("project", "user")
    list_filter = ("role", "joined_at")
    search_fields = ("project__title", "user__email")
    raw_id_fields = ("project", "user")
    readonly_fields = ("id", "joined_at")
    ordering = ("joined_at",)


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    """Admin configuration for Tag model."""

    list_display = ("name", "color", "created_at")
    list_filter = ("color",)
    search_fields = ("name",)
    readonly_fields = ("id", "created_at")


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    """Admin configuration for Task model."""

    list_display = ("code", "title", "project", "status", "priority", "assignee", "due_date")
    list_select_related = ("project", "assignee", "parent_task")
    list_filter = ("status", "priority", "due_date")
    search_fields = ("code", "title", "project__title", "assignee__email")
    raw_id_fields = ("project", "parent_task", "assignee")
    readonly_fields = ("id", "created_at", "updated_at")
    ordering = ("priority", "due_date")


@admin.register(TaskChecklistItem)
class TaskChecklistItemAdmin(admin.ModelAdmin):
    """Admin configuration for TaskChecklistItem model."""

    list_display = ("task", "label", "is_completed", "created_at")
    list_select_related = ("task",)
    list_filter = ("is_completed",)
    search_fields = ("label", "task__code", "task__title")
    raw_id_fields = ("task",)
    readonly_fields = ("id", "created_at")


@admin.register(WorkLog)
class WorkLogAdmin(admin.ModelAdmin):
    """Admin configuration for WorkLog model."""

    list_display = ("task", "user", "hours", "logged_date", "created_at")
    list_select_related = ("task", "user")
    list_filter = ("logged_date",)
    search_fields = ("task__code", "task__title", "user__email", "note")
    raw_id_fields = ("task", "user")
    readonly_fields = ("id", "created_at")
