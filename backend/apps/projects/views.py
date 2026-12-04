"""DRF views for projects, hub metrics, and project membership management."""

from __future__ import annotations

from django.db import transaction
from django.db.models import Count, Prefetch, Q, QuerySet
from django.shortcuts import get_object_or_404
from rest_framework import exceptions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from projects.models import Project, ProjectMember, ProjectRole, ProjectStatus
from projects.permissions import IsProjectManager
from projects.serializers import (
    ProjectCreateSerializer,
    ProjectMemberCreateSerializer,
    ProjectMemberItemSerializer,
    ProjectMemberUpdateSerializer,
    ProjectSummarySerializer,
)


def get_user_projects_queryset(user) -> QuerySet[Project]:
    """Return user-scoped projects with owner/profile and memberships preloaded (zero N+1)."""
    return (
        Project.objects.filter(memberships__user=user)
        .select_related("owner", "owner__profile")
        .prefetch_related(
            Prefetch(
                "memberships",
                queryset=ProjectMember.objects.select_related("user", "user__profile").order_by("joined_at"),
            )
        )
        .distinct()
    )


class ProjectPagination(PageNumberPagination):
    """Standard page-number pagination for project listings."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class ProjectListCreateAPIView(APIView):
    """
    GET  /api/v1/projects/ -> Paginated list of projects the user belongs to.
    POST /api/v1/projects/ -> Atomically create a project and assign creator as Manager.
    """

    permission_classes = [IsAuthenticated]
    pagination_class = ProjectPagination

    def get(self, request: Request) -> Response:
        queryset = get_user_projects_queryset(request.user)

        search_query = request.query_params.get("q", "").strip()
        if search_query:
            queryset = queryset.filter(
                Q(title__icontains=search_query)
                | Q(status__icontains=search_query)
                | Q(memberships__user__profile__full_name__icontains=search_query)
                | Q(memberships__user__email__icontains=search_query)
            ).distinct()

        status_filter = request.query_params.get("status", "").strip().upper()
        if status_filter:
            if status_filter not in ProjectStatus.values:
                raise exceptions.ValidationError(
                    {"status": [f"Invalid status. Must be one of: {', '.join(ProjectStatus.values)}."]}
                )
            queryset = queryset.filter(status=status_filter)

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = ProjectSummarySerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request: Request) -> Response:
        serializer = ProjectCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        project = serializer.save()
        hydrated_project = get_user_projects_queryset(request.user).get(pk=project.pk)
        return Response(ProjectSummarySerializer(hydrated_project).data, status=status.HTTP_201_CREATED)


class ProjectMetricsAPIView(APIView):
    """
    GET /api/v1/projects/metrics/ -> Aggregated hub metrics for the authenticated user.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        metrics = Project.objects.filter(memberships__user=request.user).aggregate(
            active_projects_count=Count("id", filter=Q(status=ProjectStatus.ACTIVE), distinct=True),
        )
        return Response(
            {
                "active_projects_count": metrics["active_projects_count"] or 0,
                "open_tasks_count": 0,
                "total_logged_hours": 0,
            },
            status=status.HTTP_200_OK,
        )


class ProjectMemberCreateAPIView(APIView):
    """
    POST /api/v1/projects/<uuid:project_id>/members/ -> Add a member to a project (Manager only).
    """

    permission_classes = [IsAuthenticated, IsProjectManager]

    def post(self, request: Request, project_id) -> Response:
        project = get_object_or_404(
            Project.objects.filter(memberships__user=request.user).distinct(),
            pk=project_id,
        )
        self.check_object_permissions(request, project)

        serializer = ProjectMemberCreateSerializer(
            data=request.data,
            context={"request": request, "project": project},
        )
        serializer.is_valid(raise_exception=True)
        membership = serializer.save()
        return Response(ProjectMemberItemSerializer(membership).data, status=status.HTTP_201_CREATED)


class ProjectMemberDetailAPIView(APIView):
    """
    PATCH  /api/v1/projects/<uuid:project_id>/members/<uuid:membership_id>/ -> Update member role (Manager only).
    DELETE /api/v1/projects/<uuid:project_id>/members/<uuid:membership_id>/ -> Remove member (Manager only).
    """

    permission_classes = [IsAuthenticated, IsProjectManager]

    def _get_authorized_project(self, request: Request, project_id) -> Project:
        project = get_object_or_404(
            Project.objects.filter(memberships__user=request.user).distinct(),
            pk=project_id,
        )
        self.check_object_permissions(request, project)
        return project

    def patch(self, request: Request, project_id, membership_id) -> Response:
        project = self._get_authorized_project(request, project_id)

        serializer = ProjectMemberUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_role = serializer.validated_data["role"]

        with transaction.atomic():
            membership = get_object_or_404(
                ProjectMember.objects.select_for_update(of=("self",)).select_related("user", "user__profile"),
                pk=membership_id,
                project=project,
            )
            if membership.role == ProjectRole.MANAGER and new_role != ProjectRole.MANAGER:
                manager_count = ProjectMember.objects.filter(
                    project=project,
                    role=ProjectRole.MANAGER,
                ).count()
                if manager_count <= 1:
                    raise exceptions.ValidationError(
                        {"role": ["Cannot demote the last manager of a project."]}
                    )

            membership.role = new_role
            membership.save(update_fields=["role"])

        return Response(ProjectMemberItemSerializer(membership).data, status=status.HTTP_200_OK)

    def delete(self, request: Request, project_id, membership_id) -> Response:
        project = self._get_authorized_project(request, project_id)

        with transaction.atomic():
            membership = get_object_or_404(
                ProjectMember.objects.select_for_update(),
                pk=membership_id,
                project=project,
            )
            if membership.role == ProjectRole.MANAGER:
                manager_count = ProjectMember.objects.filter(
                    project=project,
                    role=ProjectRole.MANAGER,
                ).count()
                if manager_count <= 1:
                    raise exceptions.ValidationError(
                        {
                            "detail": "Cannot remove the last manager of a project.",
                            "code": "last_manager_required",
                        }
                    )

            membership.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)
