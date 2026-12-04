/**
 * Client-Side Projects Service
 *
 * CRITICAL BOUNDARY WARNING:
 * This module imports `apiClient.ts` (browser-only Axios instance).
 * It MUST NEVER be imported into React Server Components (RSC) or Server Actions.
 */

import { apiClient } from './apiClient';
import { API_ENDPOINTS } from './apiConfig';
import type {
  AddProjectMemberPayload,
  ApiHubMetrics,
  ApiProjectMember,
  ApiProjectStatus,
  ApiProjectSummary,
  CreateProjectPayload,
  PaginatedResponse,
  UpdateProjectMemberRolePayload,
} from '@/types/api';
import type { HubMetrics, ProjectSummary } from '@/lib/types';

/**
 * Fetches a paginated list of projects accessible to the authenticated user.
 */
export async function fetchProjects(params?: {
  q?: string;
  status?: ApiProjectStatus;
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<ApiProjectSummary>> {
  const response = await apiClient.get<PaginatedResponse<ApiProjectSummary>>(
    API_ENDPOINTS.projects.list,
    { params }
  );
  return response.data;
}

/**
 * Fetches aggregated hub metrics for the authenticated user's projects.
 */
export async function fetchHubMetrics(): Promise<ApiHubMetrics> {
  const response = await apiClient.get<ApiHubMetrics>(API_ENDPOINTS.projects.metrics);
  return response.data;
}

/**
 * Creates a new project.
 */
export async function createProject(payload: CreateProjectPayload): Promise<ApiProjectSummary> {
  const response = await apiClient.post<ApiProjectSummary>(
    API_ENDPOINTS.projects.list,
    payload
  );
  return response.data;
}

/**
 * Adds a member to an existing project by email and role.
 */
export async function addProjectMember(
  projectId: string,
  payload: AddProjectMemberPayload
): Promise<ApiProjectMember> {
  const response = await apiClient.post<ApiProjectMember>(
    API_ENDPOINTS.projects.members(projectId),
    payload
  );
  return response.data;
}

/**
 * Updates the role of an existing project member.
 */
export async function updateProjectMemberRole(
  projectId: string,
  membershipId: string,
  payload: UpdateProjectMemberRolePayload
): Promise<ApiProjectMember> {
  const response = await apiClient.patch<ApiProjectMember>(
    API_ENDPOINTS.projects.memberDetail(projectId, membershipId),
    payload
  );
  return response.data;
}

/**
 * Removes a member from a project.
 */
export async function removeProjectMember(
  projectId: string,
  membershipId: string
): Promise<void> {
  await apiClient.delete(API_ENDPOINTS.projects.memberDetail(projectId, membershipId));
}

/**
 * Maps an API project summary payload to the frontend domain ProjectSummary model.
 */
export function mapApiProjectSummaryToDomain(item: ApiProjectSummary): ProjectSummary {
  return {
    project: {
      id: item.id,
      title: item.title,
      startDate: item.start_date,
      endDate: item.end_date,
      status: item.status,
      accentColor: item.accent_color,
    },
    completionPct: item.completion_pct,
    totalHours: item.total_hours,
    totalTasks: item.total_tasks,
    doneTasks: item.done_tasks,
    openTasks: item.open_tasks,
    members: item.members.map((member) => ({
      membershipId: member.membership_id,
      role: member.role,
      user: {
        id: member.user.id,
        email: member.user.email,
        isActive: member.user.is_active,
        createdAt: member.user.created_at,
        fullName: member.user.full_name,
        jobTitle: member.user.job_title,
        avatarUrl: member.user.avatar_url,
        primaryRole: member.role,
      },
    })),
    roleSummaryLabel: item.role_summary_label,
  };
}

/**
 * Maps an API hub metrics payload to the frontend domain HubMetrics model.
 */
export function mapApiHubMetricsToDomain(item: ApiHubMetrics): HubMetrics {
  return {
    activeProjectsCount: item.active_projects_count,
    openTasksCount: item.open_tasks_count,
    totalLoggedHours: item.total_logged_hours,
  };
}
