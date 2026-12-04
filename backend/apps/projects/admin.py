from django.contrib import admin

from projects.models import Project, ProjectMember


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
