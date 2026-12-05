"""Custom DRF permissions for project-level authorization."""

from __future__ import annotations

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from projects.models import Project, ProjectMember, ProjectRole, Task


def _resolve_project(obj) -> Project | None:
    """Resolve the owning Project from a Project, ProjectMember, or Task instance."""
    if isinstance(obj, Project):
        return obj
    if isinstance(obj, (ProjectMember, Task)):
        return obj.project
    return None


class IsProjectManager(BasePermission):
    """
    Allows access only to authenticated users who hold the Manager role
    on the target Project.
    """

    message = "Only project managers can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        project = _resolve_project(obj)
        if project is None:
            return False
        return ProjectMember.objects.filter(
            project=project,
            user=request.user,
            role=ProjectRole.MANAGER,
        ).exists()


class IsProjectMember(BasePermission):
    """
    Allows read access to any authenticated user who is a member of the target Project.
    """

    message = "You must be a member of this project."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        project = _resolve_project(obj)
        if project is None:
            return False
        return ProjectMember.objects.filter(
            project=project,
            user=request.user,
        ).exists()


class IsProjectContributor(BasePermission):
    """
    Allows task/checklist/tag/worklog mutations for Managers and Developers.
    Viewers are restricted to read-only access.
    """

    message = "Viewers have read-only access and cannot modify tasks."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        project = _resolve_project(obj)
        if project is None:
            return False
        return ProjectMember.objects.filter(
            project=project,
            user=request.user,
            role__in=[ProjectRole.MANAGER, ProjectRole.DEVELOPER],
        ).exists()
