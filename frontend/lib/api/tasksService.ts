/**
 * Client-Side Tasks, Tags, Checklist, and WorkLog Service
 *
 * CRITICAL BOUNDARY WARNING:
 * This module imports `apiClient.ts` (browser-only Axios instance).
 * It MUST NEVER be imported into React Server Components (RSC) or Server Actions.
 */

import { apiClient } from './apiClient';
import { API_ENDPOINTS } from './apiConfig';
import type {
  AddTaskTagPayload,
  ApiTag,
  ApiTaskCard,
  ApiTaskChecklistItem,
  ApiTaskDetail,
  ApiTaskPriority,
  ApiTaskStatus,
  ApiWorkLog,
  CreateChecklistItemPayload,
  CreateTaskPayload,
  CreateWorkLogPayload,
  UpdateTaskPayload,
} from '@/types/api';
import type {
  Tag,
  Task,
  TaskCardView,
  TaskChecklistItem,
  TaskDetailView,
  UserWithProfile,
} from '@/lib/types';

export async function fetchProjectTasks(
  projectId: string,
  params?: {
    priority?: ApiTaskPriority;
    status?: ApiTaskStatus;
    tag_ids?: string[];
    q?: string;
  }
): Promise<ApiTaskCard[]> {
  const queryParams: Record<string, string | number> = {};
  if (params?.priority !== undefined) {
    queryParams.priority = params.priority;
  }
  if (params?.status) {
    queryParams.status = params.status;
  }
  if (params?.tag_ids && params.tag_ids.length > 0) {
    queryParams.tag_ids = params.tag_ids.join(',');
  }
  if (params?.q && params.q.trim()) {
    queryParams.q = params.q.trim();
  }

  const response = await apiClient.get<ApiTaskCard[]>(
    API_ENDPOINTS.projects.tasks(projectId),
    { params: queryParams }
  );
  return response.data;
}

export async function fetchProjectTags(projectId: string): Promise<ApiTag[]> {
  const response = await apiClient.get<ApiTag[]>(API_ENDPOINTS.projects.tags(projectId));
  return response.data;
}

export async function fetchTaskDetail(
  projectId: string,
  taskId: string
): Promise<ApiTaskDetail> {
  const response = await apiClient.get<ApiTaskDetail>(
    API_ENDPOINTS.projects.taskDetail(projectId, taskId)
  );
  return response.data;
}

export async function createTask(
  projectId: string,
  payload: CreateTaskPayload
): Promise<ApiTaskDetail> {
  const response = await apiClient.post<ApiTaskDetail>(
    API_ENDPOINTS.projects.tasks(projectId),
    payload
  );
  return response.data;
}

export async function updateTask(
  projectId: string,
  taskId: string,
  payload: UpdateTaskPayload
): Promise<ApiTaskDetail> {
  const response = await apiClient.patch<ApiTaskDetail>(
    API_ENDPOINTS.projects.taskDetail(projectId, taskId),
    payload
  );
  return response.data;
}

export async function addChecklistItem(
  projectId: string,
  taskId: string,
  payload: CreateChecklistItemPayload
): Promise<ApiTaskChecklistItem> {
  const response = await apiClient.post<ApiTaskChecklistItem>(
    API_ENDPOINTS.projects.taskChecklist(projectId, taskId),
    payload
  );
  return response.data;
}

export async function toggleChecklistItem(
  projectId: string,
  taskId: string,
  itemId: string,
  isCompleted?: boolean
): Promise<ApiTaskChecklistItem> {
  const payload = isCompleted === undefined ? {} : { is_completed: isCompleted };
  const response = await apiClient.patch<ApiTaskChecklistItem>(
    API_ENDPOINTS.projects.taskChecklistItem(projectId, taskId, itemId),
    payload
  );
  return response.data;
}

export async function addTagToTask(
  projectId: string,
  taskId: string,
  payload: AddTaskTagPayload
): Promise<ApiTag> {
  const response = await apiClient.post<ApiTag>(
    API_ENDPOINTS.projects.taskTags(projectId, taskId),
    payload
  );
  return response.data;
}

export async function removeTagFromTask(
  projectId: string,
  taskId: string,
  tagId: string
): Promise<void> {
  await apiClient.delete(API_ENDPOINTS.projects.taskTagRemove(projectId, taskId, tagId));
}

export async function addWorkLog(
  projectId: string,
  taskId: string,
  payload: CreateWorkLogPayload
): Promise<ApiWorkLog> {
  const response = await apiClient.post<ApiWorkLog>(
    API_ENDPOINTS.projects.taskWorkLogs(projectId, taskId),
    payload
  );
  return response.data;
}

export function mapApiTagToDomain(tag: ApiTag): Tag {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
  };
}

function mapApiAssigneeToDomain(
  assignee: ApiTaskCard['assignee']
): UserWithProfile | null {
  if (!assignee) return null;
  return {
    id: assignee.id,
    email: assignee.email,
    isActive: assignee.is_active,
    createdAt: assignee.created_at,
    fullName: assignee.full_name || assignee.email,
    jobTitle: assignee.job_title || 'Member',
    avatarUrl: assignee.avatar_url || '',
    primaryRole: 'Developer',
  };
}

export function mapApiTaskCardToDomain(item: ApiTaskCard): TaskCardView {
  return {
    task: {
      id: item.id,
      code: item.code,
      projectId: item.project_id,
      parentTaskId: item.parent_task_id,
      assigneeId: item.assignee_id ?? '',
      title: item.title,
      priority: item.priority,
      status: item.status,
      dueDate: item.due_date,
    },
    assignee: mapApiAssigneeToDomain(item.assignee),
    tags: item.tags.map(mapApiTagToDomain),
    checklistCompleted: item.checklist_completed,
    checklistTotal: item.checklist_total,
    subtasksCount: item.subtasks_count,
    totalLoggedHours: item.total_logged_hours,
  };
}

export function mapApiTaskDetailToDomain(item: ApiTaskDetail): TaskDetailView {
  const base = mapApiTaskCardToDomain(item);
  const subtasks: Task[] = item.subtasks.map((sub) => ({
    id: sub.id,
    code: sub.code,
    projectId: sub.project_id,
    parentTaskId: sub.parent_task_id,
    assigneeId: sub.assignee_id ?? '',
    title: sub.title,
    priority: sub.priority,
    status: sub.status,
    dueDate: sub.due_date,
  }));

  const checklistItems: TaskChecklistItem[] = item.checklist_items.map((cl) => ({
    id: cl.id,
    taskId: cl.task_id,
    label: cl.label,
    isCompleted: cl.is_completed,
  }));

  const workLogs = item.work_logs.map((log) => ({
    id: log.id,
    taskId: log.task_id,
    userId: log.user_id,
    hours: log.hours,
    loggedDate: log.logged_date,
    note: log.note,
    authorName: log.author_name,
    authorFirstName: log.author_first_name,
  }));

  return {
    ...base,
    subtasks,
    checklistItems,
    workLogs,
  };
}

