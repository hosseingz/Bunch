"""DRF API tests for projects, hub metrics, and project membership management."""

from __future__ import annotations

import datetime
import uuid

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from projects.models import (
    Project,
    ProjectAccent,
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
from users.models import UserProfile

User = get_user_model()


class ProjectAPITestCase(APITestCase):
    """Comprehensive test suite for Phase 2 Projects & Memberships API."""

    def setUp(self) -> None:
        self.manager = User.objects.create_user(
            email="manager@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.manager,
            full_name="Alice Manager",
            job_title="Engineering Manager",
            avatar_url="https://example.com/alice.png",
        )

        self.developer = User.objects.create_user(
            email="dev@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.developer,
            full_name="Bob Developer",
            job_title="Backend Engineer",
        )

        self.viewer = User.objects.create_user(
            email="viewer@example.com",
            password="StrongPassword123!",
        )
        # Intentionally omit UserProfile for viewer to verify safe fallback ""

        self.outsider = User.objects.create_user(
            email="outsider@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.outsider,
            full_name="Eve Outsider",
            job_title="Product Designer",
        )

        self.project = Project.objects.create(
            owner=self.manager,
            title="Alpha Launch",
            start_date=datetime.date(2026, 1, 1),
            end_date=datetime.date(2026, 3, 1),
            status=ProjectStatus.ACTIVE,
            accent_color=ProjectAccent.TEAL,
        )
        self.manager_membership = ProjectMember.objects.create(
            project=self.project,
            user=self.manager,
            role=ProjectRole.MANAGER,
        )
        self.dev_membership = ProjectMember.objects.create(
            project=self.project,
            user=self.developer,
            role=ProjectRole.DEVELOPER,
        )

        self.outsider_project = Project.objects.create(
            owner=self.outsider,
            title="Secret Project",
            start_date=datetime.date(2026, 2, 1),
            end_date=datetime.date(2026, 4, 1),
            status=ProjectStatus.ACTIVE,
            accent_color=ProjectAccent.PINK,
        )
        ProjectMember.objects.create(
            project=self.outsider_project,
            user=self.outsider,
            role=ProjectRole.MANAGER,
        )

        self.list_create_url = reverse("projects:project-list-create")
        self.metrics_url = reverse("projects:project-metrics")

    def test_authentication_required_for_all_endpoints(self) -> None:
        members_url = reverse("projects:project-member-create", kwargs={"project_id": self.project.id})
        member_detail_url = reverse(
            "projects:project-member-detail",
            kwargs={"project_id": self.project.id, "membership_id": self.dev_membership.id},
        )

        self.assertEqual(self.client.get(self.list_create_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.post(self.list_create_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(self.metrics_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.post(members_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.patch(member_detail_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.delete(member_detail_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_projects_user_scoped_and_shape(self) -> None:
        self.client.force_authenticate(user=self.manager)
        response = self.client.get(self.list_create_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Bare PageNumberPagination envelope (no {data: ...} wrapper)
        self.assertEqual(set(response.data.keys()), {"count", "next", "previous", "results"})
        self.assertEqual(response.data["count"], 1)

        item = response.data["results"][0]
        self.assertEqual(item["id"], str(self.project.id))
        self.assertEqual(item["owner_id"], str(self.manager.id))
        self.assertEqual(item["title"], "Alpha Launch")
        self.assertEqual(item["completion_pct"], 0)
        self.assertEqual(item["total_hours"], 0)
        self.assertEqual(item["total_tasks"], 0)
        self.assertEqual(item["done_tasks"], 0)
        self.assertEqual(item["open_tasks"], 0)
        self.assertEqual(item["role_summary_label"], "2 Members • 1 Manager")
        self.assertEqual(len(item["members"]), 2)
        self.assertEqual(item["members"][0]["user"]["full_name"], "Alice Manager")

    def test_list_projects_search_status_and_pagination(self) -> None:
        completed_project = Project.objects.create(
            owner=self.manager,
            title="Beta Archive",
            start_date=datetime.date(2025, 1, 1),
            end_date=datetime.date(2025, 6, 1),
            status=ProjectStatus.COMPLETED,
        )
        ProjectMember.objects.create(
            project=completed_project,
            user=self.manager,
            role=ProjectRole.MANAGER,
        )

        self.client.force_authenticate(user=self.manager)

        # Search by member full_name
        res_q_name = self.client.get(self.list_create_url, {"q": "Bob Developer"})
        self.assertEqual(res_q_name.status_code, status.HTTP_200_OK)
        self.assertEqual(res_q_name.data["count"], 1)
        self.assertEqual(res_q_name.data["results"][0]["id"], str(self.project.id))

        # Search by member email
        res_q_email = self.client.get(self.list_create_url, {"q": "dev@example.com"})
        self.assertEqual(res_q_email.status_code, status.HTTP_200_OK)
        self.assertEqual(res_q_email.data["count"], 1)

        # Filter by status
        res_status = self.client.get(self.list_create_url, {"status": "COMPLETED"})
        self.assertEqual(res_status.status_code, status.HTTP_200_OK)
        self.assertEqual(res_status.data["count"], 1)
        self.assertEqual(res_status.data["results"][0]["id"], str(completed_project.id))

        # Invalid status returns 400 with 3-part error contract
        res_bad_status = self.client.get(self.list_create_url, {"status": "UNKNOWN"})
        self.assertEqual(res_bad_status.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_bad_status.data["code"], "validation_error")
        self.assertIn("status", res_bad_status.data["fields"])

        # Pagination page_size=1
        res_page = self.client.get(self.list_create_url, {"page_size": 1})
        self.assertEqual(res_page.status_code, status.HTTP_200_OK)
        self.assertEqual(res_page.data["count"], 2)
        self.assertEqual(len(res_page.data["results"]), 1)
        self.assertIsNotNone(res_page.data["next"])

    def test_create_project_atomic_assigns_manager(self) -> None:
        self.client.force_authenticate(user=self.developer)
        payload = {
            "title": "  Gamma Initiative  ",
            "start_date": "2026-05-01",
            "end_date": "2026-06-01",
            "accent_color": "blue",
        }
        response = self.client.post(self.list_create_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["title"], "Gamma Initiative")
        self.assertEqual(response.data["owner_id"], str(self.developer.id))
        self.assertEqual(response.data["status"], ProjectStatus.ACTIVE)
        self.assertEqual(response.data["accent_color"], ProjectAccent.BLUE)
        self.assertEqual(response.data["role_summary_label"], "1 Member • 1 Manager")

        created_id = response.data["id"]
        self.assertTrue(
            ProjectMember.objects.filter(
                project_id=created_id,
                user=self.developer,
                role=ProjectRole.MANAGER,
            ).exists()
        )

    def test_create_project_end_date_before_start_date_validation(self) -> None:
        self.client.force_authenticate(user=self.manager)
        payload = {
            "title": "Invalid Dates",
            "start_date": "2026-05-10",
            "end_date": "2026-05-01",
        }
        response = self.client.post(self.list_create_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "validation_error")
        self.assertIn("end_date", response.data["fields"])

    def test_hub_metrics_returns_user_active_count(self) -> None:
        archived = Project.objects.create(
            owner=self.manager,
            title="Old Project",
            start_date=datetime.date(2024, 1, 1),
            end_date=datetime.date(2024, 2, 1),
            status=ProjectStatus.ARCHIVED,
        )
        ProjectMember.objects.create(project=archived, user=self.manager, role=ProjectRole.MANAGER)

        self.client.force_authenticate(user=self.manager)
        response = self.client.get(self.metrics_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {
                "active_projects_count": 1,
                "open_tasks_count": 0,
                "total_logged_hours": 0,
            },
        )

    def test_add_member_permissions_and_validation(self) -> None:
        url = reverse("projects:project-member-create", kwargs={"project_id": self.project.id})

        # Non-member receives 404
        self.client.force_authenticate(user=self.outsider)
        res_outsider = self.client.post(url, {"email": "viewer@example.com", "role": "Viewer"}, format="json")
        self.assertEqual(res_outsider.status_code, status.HTTP_404_NOT_FOUND)

        # Unknown project receives 404
        unknown_url = reverse("projects:project-member-create", kwargs={"project_id": uuid.uuid4()})
        self.client.force_authenticate(user=self.manager)
        self.assertEqual(
            self.client.post(unknown_url, {"email": "viewer@example.com", "role": "Viewer"}, format="json").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Developer on project receives 403
        self.client.force_authenticate(user=self.developer)
        res_dev = self.client.post(url, {"email": "viewer@example.com", "role": "Viewer"}, format="json")
        self.assertEqual(res_dev.status_code, status.HTTP_403_FORBIDDEN)

        # Manager adds viewer (even without UserProfile) with uppercase/whitespace email
        self.client.force_authenticate(user=self.manager)
        res_ok = self.client.post(url, {"email": "  VIEWER@EXAMPLE.COM ", "role": "Viewer"}, format="json")
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data["role"], ProjectRole.VIEWER)
        self.assertEqual(res_ok.data["user"]["email"], "viewer@example.com")
        self.assertEqual(res_ok.data["user"]["full_name"], "")

        # Duplicate member rejected
        res_dup = self.client.post(url, {"email": "viewer@example.com", "role": "Developer"}, format="json")
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res_dup.data["fields"])

        # Non-existent user rejected
        res_missing = self.client.post(url, {"email": "nobody@example.com", "role": "Viewer"}, format="json")
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res_missing.data["fields"])

    def test_update_member_role_and_last_manager_protection(self) -> None:
        manager_detail_url = reverse(
            "projects:project-member-detail",
            kwargs={"project_id": self.project.id, "membership_id": self.manager_membership.id},
        )
        dev_detail_url = reverse(
            "projects:project-member-detail",
            kwargs={"project_id": self.project.id, "membership_id": self.dev_membership.id},
        )

        # Non-member receives 404
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(
            self.client.patch(dev_detail_url, {"role": "Viewer"}, format="json").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Developer receives 403
        self.client.force_authenticate(user=self.developer)
        self.assertEqual(
            self.client.patch(dev_detail_url, {"role": "Manager"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Manager cannot demote self when last manager
        self.client.force_authenticate(user=self.manager)
        res_last_mgr = self.client.patch(manager_detail_url, {"role": "Developer"}, format="json")
        self.assertEqual(res_last_mgr.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", res_last_mgr.data["fields"])

        # Promote developer to Manager, then demote original manager
        res_promote = self.client.patch(dev_detail_url, {"role": "Manager"}, format="json")
        self.assertEqual(res_promote.status_code, status.HTTP_200_OK)
        self.assertEqual(res_promote.data["role"], ProjectRole.MANAGER)

        res_demote = self.client.patch(manager_detail_url, {"role": "Developer"}, format="json")
        self.assertEqual(res_demote.status_code, status.HTTP_200_OK)
        self.assertEqual(res_demote.data["role"], ProjectRole.DEVELOPER)

    def test_delete_member_and_last_manager_protection(self) -> None:
        manager_detail_url = reverse(
            "projects:project-member-detail",
            kwargs={"project_id": self.project.id, "membership_id": self.manager_membership.id},
        )
        dev_detail_url = reverse(
            "projects:project-member-detail",
            kwargs={"project_id": self.project.id, "membership_id": self.dev_membership.id},
        )

        # Non-member receives 404
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.delete(dev_detail_url).status_code, status.HTTP_404_NOT_FOUND)

        # Developer receives 403
        self.client.force_authenticate(user=self.developer)
        self.assertEqual(self.client.delete(dev_detail_url).status_code, status.HTTP_403_FORBIDDEN)

        # Manager cannot remove last manager
        self.client.force_authenticate(user=self.manager)
        res_last = self.client.delete(manager_detail_url)
        self.assertEqual(res_last.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_last.data["code"], "last_manager_required")
        self.assertIn("detail", res_last.data)

        # Manager can remove developer
        res_del = self.client.delete(dev_detail_url)
        self.assertEqual(res_del.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(ProjectMember.objects.filter(pk=self.dev_membership.id).exists())


class TaskBoardAPITestCase(APITestCase):
    """Comprehensive test suite for Phase 3 Task Board, Subtasks, Checklist, Tags, and WorkLogs."""

    def setUp(self) -> None:
        self.manager = User.objects.create_user(
            email="mgr@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.manager,
            full_name="Alice Manager",
            job_title="Engineering Manager",
        )
        self.developer = User.objects.create_user(
            email="dev2@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.developer,
            full_name="Bob Developer",
            job_title="Backend Engineer",
        )
        self.viewer = User.objects.create_user(
            email="viewer2@example.com",
            password="StrongPassword123!",
        )
        UserProfile.objects.create(
            user=self.viewer,
            full_name="Charlie Viewer",
            job_title="Stakeholder",
        )
        self.outsider = User.objects.create_user(
            email="outsider2@example.com",
            password="StrongPassword123!",
        )

        self.project = Project.objects.create(
            owner=self.manager,
            title="Bunch Core",
            start_date=datetime.date(2026, 1, 1),
            end_date=datetime.date(2026, 6, 1),
            status=ProjectStatus.ACTIVE,
            accent_color=ProjectAccent.TEAL,
        )
        ProjectMember.objects.create(project=self.project, user=self.manager, role=ProjectRole.MANAGER)
        ProjectMember.objects.create(project=self.project, user=self.developer, role=ProjectRole.DEVELOPER)
        ProjectMember.objects.create(project=self.project, user=self.viewer, role=ProjectRole.VIEWER)

        self.tasks_url = reverse("projects:project-task-list-create", kwargs={"project_id": self.project.id})
        self.tags_url = reverse("projects:project-tag-list", kwargs={"project_id": self.project.id})

    def test_task_endpoints_require_auth_and_membership(self) -> None:
        self.assertEqual(self.client.get(self.tasks_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(self.tags_url).status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.get(self.tasks_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            self.client.post(self.tasks_url, {"title": "Hack", "due_date": "2026-03-01"}, format="json").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Viewer can read board & tags, but cannot mutate
        self.client.force_authenticate(user=self.viewer)
        self.assertEqual(self.client.get(self.tasks_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(self.tags_url).status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.post(self.tasks_url, {"title": "Viewer Task", "due_date": "2026-03-01"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_create_task_subtask_and_validation(self) -> None:
        self.client.force_authenticate(user=self.developer)

        # Create top-level task
        res_task = self.client.post(
            self.tasks_url,
            {
                "title": "Build Task API",
                "priority": 1,
                "status": "TO DO",
                "due_date": "2026-04-15",
                "assignee_id": str(self.developer.id),
            },
            format="json",
        )
        self.assertEqual(res_task.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_task.data["title"], "Build Task API")
        self.assertEqual(res_task.data["priority"], 1)
        self.assertEqual(res_task.data["assignee"]["full_name"], "Bob Developer")
        parent_id = res_task.data["id"]

        # Create subtask under parent
        res_sub = self.client.post(
            self.tasks_url,
            {
                "title": "Write serializers",
                "priority": 1,
                "status": "TO DO",
                "due_date": "2026-04-10",
                "parent_task_id": parent_id,
            },
            format="json",
        )
        self.assertEqual(res_sub.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_sub.data["parent_task_id"], parent_id)

        # Reject nesting subtask under subtask
        res_nested = self.client.post(
            self.tasks_url,
            {
                "title": "Too deep",
                "due_date": "2026-04-10",
                "parent_task_id": res_sub.data["id"],
            },
            format="json",
        )
        self.assertEqual(res_nested.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent_task_id", res_nested.data["fields"])

        # Reject non-member assignee
        res_bad_assignee = self.client.post(
            self.tasks_url,
            {
                "title": "Outsider Task",
                "due_date": "2026-04-10",
                "assignee_id": str(self.outsider.id),
            },
            format="json",
        )
        self.assertEqual(res_bad_assignee.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("assignee_id", res_bad_assignee.data["fields"])

        # Board list returns only top-level task, with subtasks_count=1
        res_board = self.client.get(self.tasks_url)
        self.assertEqual(res_board.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_board.data), 1)
        self.assertEqual(res_board.data[0]["subtasks_count"], 1)

    def test_board_filtering_and_status_update(self) -> None:
        tag_be = Tag.objects.create(name="#BACKEND", color=TagColor.BLUE)
        tag_ui = Tag.objects.create(name="#UI", color=TagColor.PINK)

        t1 = Task.objects.create(
            project=self.project,
            assignee=self.developer,
            title="Optimize SQL queries",
            priority=1,
            status=TaskStatus.IN_PROGRESS,
            due_date=datetime.date(2026, 4, 1),
        )
        t1.tags.add(tag_be)

        t2 = Task.objects.create(
            project=self.project,
            assignee=self.manager,
            title="Design Kanban cards",
            priority=3,
            status=TaskStatus.TO_DO,
            due_date=datetime.date(2026, 4, 5),
        )
        t2.tags.add(tag_ui)

        self.client.force_authenticate(user=self.developer)

        # Filter by priority=1
        res_p1 = self.client.get(self.tasks_url, {"priority": 1})
        self.assertEqual(res_p1.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res_p1.data], [str(t1.id)])

        # Filter by status=TO DO
        res_todo = self.client.get(self.tasks_url, {"status": "TO DO"})
        self.assertEqual(res_todo.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res_todo.data], [str(t2.id)])

        # Filter by tag_ids
        res_tag = self.client.get(self.tasks_url, {"tag_ids": str(tag_be.id)})
        self.assertEqual(res_tag.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res_tag.data], [str(t1.id)])

        # Filter by search query q
        res_q = self.client.get(self.tasks_url, {"q": "Kanban"})
        self.assertEqual(res_q.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res_q.data], [str(t2.id)])

        # Update status via PATCH
        detail_url = reverse(
            "projects:project-task-detail",
            kwargs={"project_id": self.project.id, "task_id": t2.id},
        )
        res_patch = self.client.patch(detail_url, {"status": "DONE"}, format="json")
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data["status"], "DONE")

    def test_checklist_tags_worklogs_and_live_metrics(self) -> None:
        task = Task.objects.create(
            project=self.project,
            assignee=self.developer,
            title="Implement WorkLogs",
            priority=2,
            status=TaskStatus.IN_PROGRESS,
            due_date=datetime.date(2026, 4, 20),
        )
        Task.objects.create(
            project=self.project,
            assignee=self.manager,
            title="Completed Task",
            priority=3,
            status=TaskStatus.DONE,
            due_date=datetime.date(2026, 4, 10),
        )

        self.client.force_authenticate(user=self.developer)

        # Checklist create & toggle
        cl_url = reverse("projects:task-checklist-create", kwargs={"project_id": self.project.id, "task_id": task.id})
        res_cl = self.client.post(cl_url, {"label": "Add check constraint"}, format="json")
        self.assertEqual(res_cl.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res_cl.data["is_completed"])

        cl_detail_url = reverse(
            "projects:task-checklist-detail",
            kwargs={"project_id": self.project.id, "task_id": task.id, "item_id": res_cl.data["id"]},
        )
        res_toggle = self.client.patch(cl_detail_url, {}, format="json")
        self.assertEqual(res_toggle.status_code, status.HTTP_200_OK)
        self.assertTrue(res_toggle.data["is_completed"])

        # Tag add (normalized to #PERF) & remove
        tag_add_url = reverse("projects:task-tag-add", kwargs={"project_id": self.project.id, "task_id": task.id})
        res_tag = self.client.post(tag_add_url, {"name": "perf"}, format="json")
        self.assertEqual(res_tag.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_tag.data["name"], "#PERF")

        tag_remove_url = reverse(
            "projects:task-tag-remove",
            kwargs={"project_id": self.project.id, "task_id": task.id, "tag_id": res_tag.data["id"]},
        )
        self.assertEqual(self.client.delete(tag_remove_url).status_code, status.HTTP_204_NO_CONTENT)

        # WorkLog validation (> 24 rejected) & creation
        wl_url = reverse("projects:task-worklog-create", kwargs={"project_id": self.project.id, "task_id": task.id})
        res_bad_wl = self.client.post(
            wl_url,
            {"hours": 25, "logged_date": "2026-04-12", "note": "Too long"},
            format="json",
        )
        self.assertEqual(res_bad_wl.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("hours", res_bad_wl.data["fields"])

        res_wl = self.client.post(
            wl_url,
            {"hours": 2.5, "logged_date": "2026-04-12", "note": "Implemented endpoints"},
            format="json",
        )
        self.assertEqual(res_wl.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_wl.data["hours"], 2.5)
        self.assertEqual(res_wl.data["author_first_name"], "Bob")

        # Verify task detail aggregates
        detail_url = reverse("projects:project-task-detail", kwargs={"project_id": self.project.id, "task_id": task.id})
        res_detail = self.client.get(detail_url)
        self.assertEqual(res_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(res_detail.data["checklist_completed"], 1)
        self.assertEqual(res_detail.data["checklist_total"], 1)
        self.assertEqual(res_detail.data["total_logged_hours"], 2.5)
        self.assertEqual(len(res_detail.data["work_logs"]), 1)

        # Verify live ProjectSummary & Hub Metrics
        res_projects = self.client.get(reverse("projects:project-list-create"))
        self.assertEqual(res_projects.status_code, status.HTTP_200_OK)
        proj_item = res_projects.data["results"][0]
        self.assertEqual(proj_item["total_tasks"], 2)
        self.assertEqual(proj_item["done_tasks"], 1)
        self.assertEqual(proj_item["open_tasks"], 1)
        self.assertEqual(proj_item["completion_pct"], 50)
        self.assertEqual(proj_item["total_hours"], 2.5)

        res_metrics = self.client.get(reverse("projects:project-metrics"))
        self.assertEqual(res_metrics.status_code, status.HTTP_200_OK)
        self.assertEqual(res_metrics.data["active_projects_count"], 1)
        self.assertEqual(res_metrics.data["open_tasks_count"], 1)
        self.assertEqual(res_metrics.data["total_logged_hours"], 2.5)
