"""URL routing for project management and membership endpoints."""

from django.urls import path

from projects.views import (
    ProjectListCreateAPIView,
    ProjectMemberCreateAPIView,
    ProjectMemberDetailAPIView,
    ProjectMetricsAPIView,
    ProjectTagListAPIView,
    ProjectTaskDetailAPIView,
    ProjectTaskListCreateAPIView,
    TaskChecklistCreateAPIView,
    TaskChecklistDetailAPIView,
    TaskTagAddAPIView,
    TaskTagRemoveAPIView,
    TaskWorkLogCreateAPIView,
)

app_name = "projects"

urlpatterns = [
    path("", ProjectListCreateAPIView.as_view(), name="project-list-create"),
    path("metrics/", ProjectMetricsAPIView.as_view(), name="project-metrics"),
    path("<uuid:project_id>/members/", ProjectMemberCreateAPIView.as_view(), name="project-member-create"),
    path(
        "<uuid:project_id>/members/<uuid:membership_id>/",
        ProjectMemberDetailAPIView.as_view(),
        name="project-member-detail",
    ),
    path("<uuid:project_id>/tags/", ProjectTagListAPIView.as_view(), name="project-tag-list"),
    path("<uuid:project_id>/tasks/", ProjectTaskListCreateAPIView.as_view(), name="project-task-list-create"),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/",
        ProjectTaskDetailAPIView.as_view(),
        name="project-task-detail",
    ),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/checklist/",
        TaskChecklistCreateAPIView.as_view(),
        name="task-checklist-create",
    ),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/checklist/<uuid:item_id>/",
        TaskChecklistDetailAPIView.as_view(),
        name="task-checklist-detail",
    ),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/tags/",
        TaskTagAddAPIView.as_view(),
        name="task-tag-add",
    ),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/tags/<uuid:tag_id>/",
        TaskTagRemoveAPIView.as_view(),
        name="task-tag-remove",
    ),
    path(
        "<uuid:project_id>/tasks/<uuid:task_id>/work-logs/",
        TaskWorkLogCreateAPIView.as_view(),
        name="task-worklog-create",
    ),
]
