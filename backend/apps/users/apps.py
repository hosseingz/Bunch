from django.apps import AppConfig


class UsersConfig(AppConfig):
    """Application configuration for the users domain."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "users"
    verbose_name = "Users"

