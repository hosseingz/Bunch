export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

export type ProjectRole = 'Manager' | 'Developer' | 'Viewer';

export type TaskPriority = 1 | 2 | 3 | 4 | 5;

export type TaskStatus = 'TO DO' | 'IN PROGRESS' | 'DONE';

export type TagColor = 'blue' | 'pink' | 'yellow' | 'teal' | 'orange';

export type ProjectAccent = 'yellow' | 'pink' | 'teal' | 'orange' | 'blue';

// Table 1: users
export interface User {
  id: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

// Table 2: user_profiles (strictly NO hourly rate)
export interface UserProfile {
  userId: string;
  fullName: string;
  jobTitle: string;
  avatarUrl: string;
}

// Table 3: projects
export interface Project {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: ProjectStatus;
  accentColor: ProjectAccent;
}

// Table 4: project_members (strictly NO hourly rate)
export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
}

// Table 5: tasks (supports self-referencing parentTaskId for subtasks)
export interface Task {
  id: string;
  code: string;
  projectId: string;
  parentTaskId: string | null;
  assigneeId: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD
}

// Table 6: task_checklist
export interface TaskChecklistItem {
  id: string;
  taskId: string;
  label: string;
  isCompleted: boolean;
}

// Table 7: tags
export interface Tag {
  id: string;
  name: string; // e.g., "#BACKEND"
  color: TagColor;
}

// Table 8: task_tags
export interface TaskTag {
  taskId: string;
  tagId: string;
}

// Table 9: work_logs
export interface WorkLog {
  id: string;
  taskId: string;
  userId: string;
  hours: number;
  loggedDate: string; // YYYY-MM-DD
  note: string;
}

export interface PeaPodDatabase {
  users: User[];
  userProfiles: UserProfile[];
  projects: Project[];
  projectMembers: ProjectMember[];
  tasks: Task[];
  taskChecklist: TaskChecklistItem[];
  tags: Tag[];
  taskTags: TaskTag[];
  workLogs: WorkLog[];
}

export interface UserWithProfile extends User {
  fullName: string;
  jobTitle: string;
  avatarUrl: string;
  primaryRole: ProjectRole;
}

export interface ProjectSummary {
  project: Project;
  completionPct: number;
  totalHours: number;
  totalTasks: number;
  doneTasks: number;
  openTasks: number;
  members: Array<{
    membershipId: string;
    user: UserWithProfile;
    role: ProjectRole;
  }>;
  roleSummaryLabel: string;
}

export interface HubMetrics {
  activeProjectsCount: number;
  openTasksCount: number;
  totalLoggedHours: number;
}

export interface TaskFilterState {
  priority: TaskPriority | 'ALL';
  status: TaskStatus | 'ALL';
  tagIds: string[];
  searchQuery: string;
}

export interface TaskCardView {
  task: Task;
  assignee: UserWithProfile | null;
  tags: Tag[];
  checklistCompleted: number;
  checklistTotal: number;
  subtasksCount: number;
  totalLoggedHours: number;
}

export interface TaskDetailView extends TaskCardView {
  subtasks: Task[];
  checklistItems: TaskChecklistItem[];
  workLogs: Array<WorkLog & { authorName: string; authorFirstName: string }>;
}

// SQL Analytics View Result Rows
export interface ProjectProgressRow {
  projectId: string;
  projectName: string;
  progressPct: number;
  totalHours: number;
}

export interface TaskHierarchyRow {
  parentId: string;
  parentTask: string;
  subtaskId: string;
  subtask: string;
  status: TaskStatus;
}

export interface ContributorWorkloadRow {
  userId: string;
  memberName: string;
  role: ProjectRole;
  loggedHours: number;
}

export interface UnloggedTaskRow {
  taskId: string;
  projectId: string;
  taskTitle: string;
  assigneeName: string;
  loggedHours: number;
}

export type AppView = 'login' | 'signup' | 'projects' | 'board' | 'analytics' | 'profile';
