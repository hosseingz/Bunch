"""DRF views for projects, hub metrics, and project membership management."""

from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.db.models import Count, DecimalField, OuterRef, Prefetch, Q, QuerySet, Subquery, Sum
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import exceptions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from projects.models import (
    Project,
    ProjectMember,
    ProjectRole,
    ProjectStatus,
    Tag,
    TagColor,
    Task,
    TaskChecklistItem,
    TaskStatus,
    WorkLog,
)
from projects.permissions import IsProjectContributor, IsProjectManager, IsProjectMember
from projects.serializers import (
    ChecklistItemCreateSerializer,
    ChecklistItemUpdateSerializer,
    ProjectCreateSerializer,
    ProjectMemberCreateSerializer,
    ProjectMemberItemSerializer,
    ProjectMemberUpdateSerializer,
    ProjectSummarySerializer,
    TagSerializer,
    TaskCardSerializer,
    TaskChecklistItemSerializer,
    TaskCreateSerializer,
    TaskDetailSerializer,
    TaskTagAddSerializer,
    TaskUpdateSerializer,
    WorkLogCreateSerializer,
    WorkLogSerializer,
)


def get_user_projects_queryset(user) -> QuerySet[Project]:
    """Return user-scoped projects with memberships and task/hour metrics preloaded (zero N+1)."""
    hours_subquery = (
        WorkLog.objects.filter(task__project=OuterRef("pk"))
        .values("task__project")
        .annotate(total=Sum("hours"))
        .values("total")[:1]
    )
    return (
        Project.objects.filter(memberships__user=user)
        .select_related("owner", "owner__profile")
        .annotate(
            _total_tasks=Count(
                "tasks",
                filter=Q(tasks__parent_task__isnull=True),
                distinct=True,
            ),
            _done_tasks=Count(
                "tasks",
                filter=Q(tasks__parent_task__isnull=True, tasks__status=TaskStatus.DONE),
                distinct=True,
            ),
            _total_hours=Coalesce(
                Subquery(hours_subquery, output_field=DecimalField(max_digits=10, decimal_places=2)),
                Decimal("0.00"),
            ),
        )
        .prefetch_related(
            Prefetch(
                "memberships",
                queryset=ProjectMember.objects.select_related("user", "user__profile").order_by("joined_at"),
            )
        )
        .distinct()
    )


def get_project_tasks_queryset(project: Project) -> QuerySet[Task]:
    """Return prefetched Task queryset for a project (zero N+1)."""
    return (
        Task.objects.filter(project=project)
        .select_related("assignee", "assignee__profile", "parent_task")
        .prefetch_related(
            "tags",
            "checklist_items",
            "subtasks",
            Prefetch(
                "work_logs",
                queryset=WorkLog.objects.select_related("user", "user__profile").order_by("-logged_date", "-created_at"),
            ),
        )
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
        user_project_ids = Project.objects.filter(memberships__user=request.user).values("id")
        active_projects_count = (
            Project.objects.filter(memberships__user=request.user, status=ProjectStatus.ACTIVE)
            .distinct()
            .count()
        )
        open_tasks_count = (
            Task.objects.filter(
                project_id__in=user_project_ids,
                parent_task__isnull=True,
            )
            .exclude(status=TaskStatus.DONE)
            .count()
        )
        total_hours = (
            WorkLog.objects.filter(task__project_id__in=user_project_ids).aggregate(
                total=Coalesce(Sum("hours"), Decimal("0.00"))
            )["total"]
        )
        total_logged_hours = round(float(total_hours), 1)
        if total_logged_hours == int(total_logged_hours):
            total_logged_hours = int(total_logged_hours)

        return Response(
            {
                "active_projects_count": active_projects_count,
                "open_tasks_count": open_tasks_count,
                "total_logged_hours": total_logged_hours,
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


class ProjectScopeMixin:
    """Shared helper to resolve an authorized project and enforce object permissions."""

    def _get_authorized_project(self, request: Request, project_id) -> Project:
        project = get_object_or_404(
            Project.objects.filter(memberships__user=request.user).distinct(),
            pk=project_id,
        )
        self.check_object_permissions(request, project)
        return project


class ProjectTaskListCreateAPIView(ProjectScopeMixin, APIView):
    """
    GET  /api/v1/projects/<uuid:project_id>/tasks/ -> Filtered top-level tasks for the Kanban board.
    POST /api/v1/projects/<uuid:project_id>/tasks/ -> Create a task or subtask in the project.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsProjectMember()]
        return [IsAuthenticated(), IsProjectContributor()]

    def get(self, request: Request, project_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        queryset = get_project_tasks_queryset(project).filter(parent_task__isnull=True)

        priority_param = request.query_params.get("priority", "").strip()
        if priority_param and priority_param.upper() != "ALL":
            try:
                priority_val = int(priority_param)
            except ValueError as exc:
                raise exceptions.ValidationError({"priority": ["Priority must be an integer between 1 and 5."]}) from exc
            if priority_val < 1 or priority_val > 5:
                raise exceptions.ValidationError({"priority": ["Priority must be between 1 and 5."]})
            queryset = queryset.filter(priority=priority_val)

        status_param = request.query_params.get("status", "").strip().upper()
        if status_param and status_param != "ALL":
            if status_param not in TaskStatus.values:
                raise exceptions.ValidationError(
                    {"status": [f"Invalid status. Must be one of: {', '.join(TaskStatus.values)}."]}
                )
            queryset = queryset.filter(status=status_param)

        raw_tag_ids = request.query_params.getlist("tag_ids")
        tag_ids: list[str] = []
        for entry in raw_tag_ids:
            for part in entry.split(","):
                cleaned = part.strip()
                if cleaned:
                    tag_ids.append(cleaned)
        if tag_ids:
            queryset = queryset.filter(tags__id__in=tag_ids).distinct()

        search_query = request.query_params.get("q", "").strip()
        if search_query:
            queryset = queryset.filter(
                Q(title__icontains=search_query)
                | Q(code__icontains=search_query)
                | Q(tags__name__icontains=search_query)
            ).distinct()

        serializer = TaskCardSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request: Request, project_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        serializer = TaskCreateSerializer(
            data=request.data,
            context={"request": request, "project": project},
        )
        serializer.is_valid(raise_exception=True)
        task = serializer.save()
        hydrated = get_project_tasks_queryset(project).get(pk=task.pk)
        return Response(TaskDetailSerializer(hydrated).data, status=status.HTTP_201_CREATED)


class ProjectTagListAPIView(ProjectScopeMixin, APIView):
    """
    GET /api/v1/projects/<uuid:project_id>/tags/ -> Bounded list of tags for board filtering.
    """

    permission_classes = [IsAuthenticated, IsProjectMember]

    def get(self, request: Request, project_id) -> Response:
        self._get_authorized_project(request, project_id)
        tags = Tag.objects.all().order_by("name")
        return Response(TagSerializer(tags, many=True).data, status=status.HTTP_200_OK)


class ProjectTaskDetailAPIView(ProjectScopeMixin, APIView):
    """
    GET    /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/ -> Full task detail drawer payload.
    PATCH  /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/ -> Update task status or fields.
    DELETE /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/ -> Delete task.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsProjectMember()]
        return [IsAuthenticated(), IsProjectContributor()]

    def get(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(get_project_tasks_queryset(project), pk=task_id)
        return Response(TaskDetailSerializer(task).data, status=status.HTTP_200_OK)

    def patch(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)

        serializer = TaskUpdateSerializer(
            data=request.data,
            context={"request": request, "project": project},
        )
        serializer.is_valid(raise_exception=True)

        update_fields: list[str] = []
        for field in ("title", "priority", "status", "due_date", "assignee_id"):
            if field in serializer.validated_data:
                setattr(task, field, serializer.validated_data[field])
                update_fields.append(field)

        if update_fields:
            task.save(update_fields=[*update_fields, "updated_at"])

        hydrated = get_project_tasks_queryset(project).get(pk=task.pk)
        return Response(TaskDetailSerializer(hydrated).data, status=status.HTTP_200_OK)

    def delete(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)
        task.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskChecklistCreateAPIView(ProjectScopeMixin, APIView):
    """
    POST /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/checklist/ -> Add checklist item.
    """

    permission_classes = [IsAuthenticated, IsProjectContributor]

    def post(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)
        serializer = ChecklistItemCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = TaskChecklistItem.objects.create(
            task=task,
            label=serializer.validated_data["label"],
        )
        return Response(TaskChecklistItemSerializer(item).data, status=status.HTTP_201_CREATED)


class TaskChecklistDetailAPIView(ProjectScopeMixin, APIView):
    """
    PATCH  /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/checklist/<uuid:item_id>/ -> Toggle/update item.
    DELETE /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/checklist/<uuid:item_id>/ -> Delete item.
    """

    permission_classes = [IsAuthenticated, IsProjectContributor]

    def patch(self, request: Request, project_id, task_id, item_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)
        item = get_object_or_404(TaskChecklistItem.objects.filter(task=task), pk=item_id)

        serializer = ChecklistItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        update_fields: list[str] = []
        if "is_completed" in serializer.validated_data:
            item.is_completed = serializer.validated_data["is_completed"]
            update_fields.append("is_completed")
        elif "label" not in serializer.validated_data:
            item.is_completed = not item.is_completed
            update_fields.append("is_completed")

        if "label" in serializer.validated_data:
            item.label = serializer.validated_data["label"]
            update_fields.append("label")

        if update_fields:
            item.save(update_fields=update_fields)

        return Response(TaskChecklistItemSerializer(item).data, status=status.HTTP_200_OK)

    def delete(self, request: Request, project_id, task_id, item_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)
        item = get_object_or_404(TaskChecklistItem.objects.filter(task=task), pk=item_id)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskTagAddAPIView(ProjectScopeMixin, APIView):
    """
    POST /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/tags/ -> Attach or create+attach a tag.
    """

    permission_classes = [IsAuthenticated, IsProjectContributor]

    def post(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)

        serializer = TaskTagAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tag_name = serializer.validated_data["name"]

        palette = [TagColor.BLUE, TagColor.PINK, TagColor.YELLOW, TagColor.TEAL, TagColor.ORANGE]
        color_choice = palette[sum(ord(ch) for ch in tag_name) % len(palette)]

        with transaction.atomic():
            tag, _ = Tag.objects.get_or_create(
                name=tag_name,
                defaults={"color": color_choice},
            )
            task.tags.add(tag)

        return Response(TagSerializer(tag).data, status=status.HTTP_201_CREATED)


class TaskTagRemoveAPIView(ProjectScopeMixin, APIView):
    """
    DELETE /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/tags/<uuid:tag_id>/ -> Detach tag from task.
    """

    permission_classes = [IsAuthenticated, IsProjectContributor]

    def delete(self, request: Request, project_id, task_id, tag_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)
        tag = get_object_or_404(Tag, pk=tag_id)
        task.tags.remove(tag)
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskWorkLogCreateAPIView(ProjectScopeMixin, APIView):
    """
    POST /api/v1/projects/<uuid:project_id>/tasks/<uuid:task_id>/work-logs/ -> Log hours against a task.
    """

    permission_classes = [IsAuthenticated, IsProjectContributor]

    def post(self, request: Request, project_id, task_id) -> Response:
        project = self._get_authorized_project(request, project_id)
        task = get_object_or_404(Task.objects.filter(project=project), pk=task_id)

        serializer = WorkLogCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        work_log = WorkLog.objects.create(
            task=task,
            user=request.user,
            hours=serializer.validated_data["hours"],
            logged_date=serializer.validated_data["logged_date"],
            note=serializer.validated_data["note"],
        )
        hydrated = WorkLog.objects.select_related("user", "user__profile").get(pk=work_log.pk)
        return Response(WorkLogSerializer(hydrated).data, status=status.HTTP_201_CREATED)
