from django.apps import AppConfig


class ProjectsConfig(AppConfig):
    """Application configuration for the projects domain."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "projects"
    verbose_name = "Projects"
