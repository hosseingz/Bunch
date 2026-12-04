"""Custom DRF permissions for project-level authorization."""

from __future__ import annotations

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from projects.models import Project, ProjectMember, ProjectRole


class IsProjectManager(BasePermission):
    """
    Allows access only to authenticated users who hold the Manager role
    on the target Project.
    """

    message = "Only project managers can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        project = obj.project if isinstance(obj, ProjectMember) else obj
        if not isinstance(project, Project):
            return False
        return ProjectMember.objects.filter(
            project=project,
            user=request.user,
            role=ProjectRole.MANAGER,
        ).exists()
