from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from users.models import User, UserProfile


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Admin configuration for email-based User model."""

    list_display = ("email", "get_full_name", "is_staff", "is_active", "created_at")
    list_select_related = ("profile",)
    list_filter = ("is_staff", "is_superuser", "is_active")
    search_fields = ("email", "profile__full_name")
    ordering = ("-created_at",)
    readonly_fields = ("id", "created_at", "last_login")

    fieldsets = (
        (None, {"fields": ("id", "email", "password")}),
        (
            "Permissions",
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Important dates", {"fields": ("last_login", "created_at")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "password1", "password2", "is_staff", "is_active"),
            },
        ),
    )

    @admin.display(description="Full Name", ordering="profile__full_name")
    def get_full_name(self, obj: User) -> str:
        """Return the user's profile full name when present."""
        return obj.profile.full_name if hasattr(obj, "profile") else "-"


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    """Admin configuration for 1:1 UserProfile model."""

    list_display = ("user", "full_name", "job_title")
    list_select_related = ("user",)
    search_fields = ("full_name", "job_title", "user__email")
    raw_id_fields = ("user",)

