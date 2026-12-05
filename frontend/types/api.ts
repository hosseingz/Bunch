/**
 * Canonical API Type Definitions for Next.js and DRF Integration.
 *
 * Enforces strict typing across API boundaries, eliminating 'any' pollution
 * and ensuring field names strictly mirror DRF serializers.
 */

/**
 * Standardized DRF PageNumberPagination envelope.
 * Guaranteed shape for all pageable collection endpoints.
 */
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/**
 * Standardized 3-part DRF Error Contract.
 * Produced by config.exceptions.api_exception_handler.
 */
export interface ApiError {
  /** High-level human-readable summary message. Always present as a string. */
  detail: string;
  /** Stable snake_case machine identifier (e.g. 'validation_error', 'token_refresh_required'). */
  code: string;
  /** Field-specific validation errors. Populated only on 400 validation failures. */
  fields?: Record<string, string[]>;
}

/** Alias preserved for compatibility with shared sync templates. */
export type ApiErrorResponse = ApiError;

/**
 * User profile metadata nested inside AuthUser (mirrors UserProfileSerializer).
 */
export interface AuthUserProfile {
  user_id: string;
  full_name: string;
  job_title: string;
  avatar_url: string;
}

/**
 * Authenticated user payload returned by /api/v1/auth/me/, /login/, and /register/
 * (mirrors UserMeSerializer).
 */
export interface AuthUser {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
  profile: AuthUserProfile;
}

/**
 * Request payload for POST /api/v1/auth/login/.
 */
export interface LoginPayload {
  email: string;
  password: string;
}

/**
 * Request payload for POST /api/v1/auth/register/
 * (mirrors RegisterSerializer).
 */
export interface RegisterPayload {
  full_name: string;
  job_title?: string;
  email: string;
  password: string;
  confirm_password: string;
}

export type ApiProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

export type ApiProjectRole = 'Manager' | 'Developer' | 'Viewer';

export type ApiProjectAccent = 'yellow' | 'pink' | 'teal' | 'orange' | 'blue';

/**
 * User details nested inside a project membership record.
 */
export interface ApiProjectMemberUser {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
  full_name: string;
  job_title: string;
  avatar_url: string;
}

/**
 * Project membership entry returned by /api/v1/projects/ and /members/ endpoints.
 */
export interface ApiProjectMember {
  membership_id: string;
  role: ApiProjectRole;
  joined_at: string;
  user: ApiProjectMemberUser;
}

/**
 * Project summary payload returned by /api/v1/projects/.
 */
export interface ApiProjectSummary {
  id: string;
  owner_id: string;
  title: string;
  start_date: string;
  end_date: string;
  status: ApiProjectStatus;
  accent_color: ApiProjectAccent;
  created_at: string;
  completion_pct: number;
  total_hours: number;
  total_tasks: number;
  done_tasks: number;
  open_tasks: number;
  role_summary_label: string;
  members: ApiProjectMember[];
}

/**
 * Aggregated hub metrics returned by /api/v1/projects/metrics/.
 */
export interface ApiHubMetrics {
  active_projects_count: number;
  open_tasks_count: number;
  total_logged_hours: number;
}

/**
 * Request payload for POST /api/v1/projects/.
 */
export interface CreateProjectPayload {
  title: string;
  start_date: string;
  end_date: string;
  status?: ApiProjectStatus;
  accent_color?: ApiProjectAccent;
}

/**
 * Request payload for POST /api/v1/projects/{projectId}/members/.
 */
export interface AddProjectMemberPayload {
  email: string;
  role: ApiProjectRole;
}

/**
 * Request payload for PATCH /api/v1/projects/{projectId}/members/{membershipId}/.
 */
export interface UpdateProjectMemberRolePayload {
  role: ApiProjectRole;
}

export type ApiTaskPriority = 1 | 2 | 3 | 4 | 5;

export type ApiTaskStatus = 'TO DO' | 'IN PROGRESS' | 'DONE';

export type ApiTagColor = 'blue' | 'pink' | 'yellow' | 'teal' | 'orange';

export interface ApiTag {
  id: string;
  name: string;
  color: ApiTagColor;
}

export interface ApiTaskAssignee {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
  full_name: string;
  job_title: string;
  avatar_url: string;
}

export interface ApiTaskChecklistItem {
  id: string;
  task_id: string;
  label: string;
  is_completed: boolean;
}

export interface ApiWorkLog {
  id: string;
  task_id: string;
  user_id: string;
  hours: number;
  logged_date: string;
  note: string;
  author_name: string;
  author_first_name: string;
}

export interface ApiSubtask {
  id: string;
  code: string;
  project_id: string;
  parent_task_id: string | null;
  assignee_id: string | null;
  title: string;
  priority: ApiTaskPriority;
  status: ApiTaskStatus;
  due_date: string;
}

export interface ApiTaskCard {
  id: string;
  code: string;
  project_id: string;
  parent_task_id: string | null;
  assignee_id: string | null;
  title: string;
  priority: ApiTaskPriority;
  status: ApiTaskStatus;
  due_date: string;
  assignee: ApiTaskAssignee | null;
  tags: ApiTag[];
  checklist_completed: number;
  checklist_total: number;
  subtasks_count: number;
  total_logged_hours: number;
}

export interface ApiTaskDetail extends ApiTaskCard {
  subtasks: ApiSubtask[];
  checklist_items: ApiTaskChecklistItem[];
  work_logs: ApiWorkLog[];
}

export interface CreateTaskPayload {
  title: string;
  priority?: ApiTaskPriority;
  status?: ApiTaskStatus;
  due_date: string;
  assignee_id?: string | null;
  parent_task_id?: string | null;
}

export interface UpdateTaskPayload {
  title?: string;
  priority?: ApiTaskPriority;
  status?: ApiTaskStatus;
  due_date?: string;
  assignee_id?: string | null;
}

export interface CreateChecklistItemPayload {
  label: string;
}

export interface AddTaskTagPayload {
  name: string;
}

export interface CreateWorkLogPayload {
  hours: number;
  logged_date: string;
  note: string;
}

