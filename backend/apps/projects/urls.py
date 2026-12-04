"""URL routing for project management and membership endpoints."""

from django.urls import path

from projects.views import (
    ProjectListCreateAPIView,
    ProjectMemberCreateAPIView,
    ProjectMemberDetailAPIView,
    ProjectMetricsAPIView,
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
]
