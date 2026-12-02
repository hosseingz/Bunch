import type {
  ContributorWorkloadRow,
  HubMetrics,
  PeaPodDatabase,
  Project,
  ProjectProgressRow,
  ProjectRole,
  ProjectSummary,
  Tag,
  TaskCardView,
  TaskDetailView,
  TaskFilterState,
  TaskHierarchyRow,
  UnloggedTaskRow,
  UserWithProfile,
} from './types';

export const SQL_VIEWS = {
  projectProgress: {
    viewName: 'V_PROJECT_PROGRESS_SUMMARY',
    latencyLabel: '14ms',
    query: `SELECT p.title AS project_pod,
  ROUND(100.0 * COUNT(*) FILTER (WHERE t.status = 'DONE') / NULLIF(COUNT(t.id), 0), 0) AS progress_pct,
  COALESCE(SUM(w.hours), 0) AS total_hours
FROM projects p
LEFT JOIN tasks t ON t.project_id = p.id AND t.parent_task_id IS NULL
LEFT JOIN work_logs w ON w.task_id = t.id
GROUP BY p.id
ORDER BY total_hours DESC;`,
  },
  taskHierarchy: {
    viewName: 'V_TASK_HIERARCHY_TREE',
    latencyLabel: '9ms',
    query: `SELECT parent.title AS parent_task,
  child.title AS child_subtask,
  child.status
FROM tasks parent
JOIN tasks child ON child.parent_task_id = parent.id
ORDER BY parent.id, child.id;`,
  },
  contributorsWorkload: {
    viewName: 'V_TOP_CONTRIBUTORS_WORKLOAD',
    latencyLabel: '11ms',
    query: `SELECT up.full_name AS member,
  pm.role,
  ROUND(SUM(w.hours), 1) AS logged_hours
FROM users u
JOIN user_profiles up ON up.user_id = u.id
JOIN project_members pm ON pm.user_id = u.id
JOIN work_logs w ON w.user_id = u.id
GROUP BY u.id, up.full_name, pm.role
ORDER BY logged_hours DESC;`,
  },
  unloggedTasks: {
    viewName: 'V_UNLOGGED_TASKS_ALERT',
    latencyLabel: '7ms',
    query: `SELECT t.title AS task_title,
  up.full_name AS assignee,
  0.0 AS logged_hours
FROM tasks t
LEFT JOIN work_logs w ON w.task_id = t.id
JOIN user_profiles up ON up.user_id = t.assignee_id
JOIN projects p ON p.id = t.project_id
WHERE t.parent_task_id IS NULL
  AND p.status <> 'ARCHIVED'
  AND w.id IS NULL
ORDER BY t.priority ASC, t.due_date ASC;`,
  },
} as const;

const ROLE_PRIORITY: Record<ProjectRole, number> = {
  Manager: 1,
  Developer: 2,
  Viewer: 3,
};

export function getPrimaryRoleForUser(db: PeaPodDatabase, userId: string): ProjectRole {
  const memberships = db.projectMembers.filter((m) => m.userId === userId);
  if (memberships.length === 0) return 'Developer';
  return memberships.reduce<ProjectRole>((best, curr) => {
    return ROLE_PRIORITY[curr.role] < ROLE_PRIORITY[best] ? curr.role : best;
  }, memberships[0].role);
}

export function getUserWithProfile(db: PeaPodDatabase, userId: string): UserWithProfile | null {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  const profile = db.userProfiles.find((p) => p.userId === userId);
  return {
    ...user,
    fullName: profile?.fullName ?? user.email.split('@')[0],
    jobTitle: profile?.jobTitle ?? 'Pod Member',
    avatarUrl: profile?.avatarUrl ?? '/avatars/mina.png',
    primaryRole: getPrimaryRoleForUser(db, userId),
  };
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIndex = Number(parts[1]) - 1;
  const day = parts[2].padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthIndex < 0 || monthIndex > 11) return isoDate;
  return `${months[monthIndex]} ${day}`;
}

export function formatDateRange(startDate: string, endDate: string): string {
  return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
}

export function formatHours(hours: number): string {
  return `${(Math.round(hours * 10) / 10).toFixed(1)}h`;
}

export function formatRoleSummary(roles: ProjectRole[]): string {
  const counts: Record<ProjectRole, number> = { Manager: 0, Developer: 0, Viewer: 0 };
  for (const r of roles) counts[r] += 1;
  const parts: string[] = [];
  if (counts.Manager > 0) parts.push(`${counts.Manager} MGR`);
  if (counts.Developer > 0) parts.push(`${counts.Developer} DEV`);
  if (counts.Viewer > 0) parts.push(`${counts.Viewer} VIEW`);
  return parts.length > 0 ? parts.join(' • ') : 'NO MEMBERS';
}

export function getProjectSummary(db: PeaPodDatabase, project: Project): ProjectSummary {
  const topLevelTasks = db.tasks.filter(
    (t) => t.projectId === project.id && t.parentTaskId === null
  );
  const allProjectTaskIds = new Set(
    db.tasks.filter((t) => t.projectId === project.id).map((t) => t.id)
  );
  const totalTasks = topLevelTasks.length;
  const doneTasks = topLevelTasks.filter((t) => t.status === 'DONE').length;
  const openTasks = totalTasks - doneTasks;
  const completionPct =
    project.status === 'COMPLETED'
      ? 100
      : totalTasks === 0
        ? 0
        : Math.round((doneTasks / totalTasks) * 100);

  const totalHours = db.workLogs
    .filter((w) => allProjectTaskIds.has(w.taskId))
    .reduce((sum, w) => sum + w.hours, 0);

  const members = db.projectMembers
    .filter((pm) => pm.projectId === project.id)
    .map((pm) => {
      const user = getUserWithProfile(db, pm.userId);
      if (!user) return null;
      return { membershipId: pm.id, user, role: pm.role };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    project,
    completionPct,
    totalHours: Math.round(totalHours * 10) / 10,
    totalTasks,
    doneTasks,
    openTasks,
    members,
    roleSummaryLabel: formatRoleSummary(members.map((m) => m.role)),
  };
}

export function getHubMetrics(db: PeaPodDatabase): HubMetrics {
  const activeProjectsCount = db.projects.filter((p) => p.status === 'ACTIVE').length;
  const openTasksCount = db.tasks.filter(
    (t) => t.parentTaskId === null && t.status !== 'DONE'
  ).length;
  const totalLoggedHours =
    Math.round(db.workLogs.reduce((sum, w) => sum + w.hours, 0) * 10) / 10;
  return {
    activeProjectsCount,
    openTasksCount,
    totalLoggedHours,
  };
}

export function getTagsForTask(db: PeaPodDatabase, taskId: string): Tag[] {
  const tagIds = new Set(db.taskTags.filter((tt) => tt.taskId === taskId).map((tt) => tt.tagId));
  return db.tags.filter((tag) => tagIds.has(tag.id));
}

export function filterProjectTasks(
  db: PeaPodDatabase,
  projectId: string,
  filters: TaskFilterState
): TaskCardView[] {
  const query = filters.searchQuery.trim().toLowerCase();

  return db.tasks
    .filter((t) => t.projectId === projectId && t.parentTaskId === null)
    .filter((t) => (filters.priority === 'ALL' ? true : t.priority === filters.priority))
    .filter((t) => (filters.status === 'ALL' ? true : t.status === filters.status))
    .filter((t) => {
      if (filters.tagIds.length === 0) return true;
      const taskTagIds = new Set(
        db.taskTags.filter((tt) => tt.taskId === t.id).map((tt) => tt.tagId)
      );
      return filters.tagIds.some((id) => taskTagIds.has(id));
    })
    .filter((t) => {
      if (!query) return true;
      const assignee = getUserWithProfile(db, t.assigneeId);
      const tags = getTagsForTask(db, t.id);
      return (
        t.title.toLowerCase().includes(query) ||
        t.code.toLowerCase().includes(query) ||
        (assignee?.fullName.toLowerCase().includes(query) ?? false) ||
        tags.some((tag) => tag.name.toLowerCase().includes(query))
      );
    })
    .map((task) => {
      const checklistItems = db.taskChecklist.filter((c) => c.taskId === task.id);
      const subtasks = db.tasks.filter((sub) => sub.parentTaskId === task.id);
      const totalLoggedHours =
        Math.round(
          db.workLogs.filter((w) => w.taskId === task.id).reduce((s, w) => s + w.hours, 0) * 10
        ) / 10;

      return {
        task,
        assignee: getUserWithProfile(db, task.assigneeId),
        tags: getTagsForTask(db, task.id),
        checklistCompleted: checklistItems.filter((c) => c.isCompleted).length,
        checklistTotal: checklistItems.length,
        subtasksCount: subtasks.length,
        totalLoggedHours,
      };
    })
    .sort((a, b) => {
      if (a.task.status === 'DONE' && b.task.status === 'DONE') {
        return b.task.dueDate.localeCompare(a.task.dueDate);
      }
      return a.task.priority - b.task.priority || a.task.dueDate.localeCompare(b.task.dueDate);
    });
}

export function getTaskDetail(db: PeaPodDatabase, taskId: string): TaskDetailView | null {
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task) return null;

  const checklistItems = db.taskChecklist.filter((c) => c.taskId === task.id);
  const subtasks = db.tasks.filter((sub) => sub.parentTaskId === task.id);
  const workLogs = db.workLogs
    .filter((w) => w.taskId === task.id)
    .sort((a, b) => b.loggedDate.localeCompare(a.loggedDate))
    .map((w) => {
      const author = getUserWithProfile(db, w.userId);
      const fullName = author?.fullName ?? 'Teammate';
      return {
        ...w,
        authorName: fullName,
        authorFirstName: fullName.split(' ')[0],
      };
    });
  const totalLoggedHours =
    Math.round(workLogs.reduce((sum, w) => sum + w.hours, 0) * 10) / 10;

  return {
    task,
    assignee: getUserWithProfile(db, task.assigneeId),
    tags: getTagsForTask(db, task.id),
    checklistCompleted: checklistItems.filter((c) => c.isCompleted).length,
    checklistTotal: checklistItems.length,
    subtasksCount: subtasks.length,
    totalLoggedHours,
    subtasks,
    checklistItems,
    workLogs,
  };
}

// === LIVE SQL ANALYTICS VIEW EVALUATORS ===

export function queryProjectProgressSummary(db: PeaPodDatabase): ProjectProgressRow[] {
  return db.projects
    .map((project) => {
      const summary = getProjectSummary(db, project);
      return {
        projectId: project.id,
        projectName: project.title,
        progressPct: summary.completionPct,
        totalHours: summary.totalHours,
      };
    })
    .sort((a, b) => b.totalHours - a.totalHours);
}

export function queryTaskHierarchyTree(db: PeaPodDatabase): TaskHierarchyRow[] {
  const rows: TaskHierarchyRow[] = [];
  for (const child of db.tasks) {
    if (!child.parentTaskId) continue;
    const parent = db.tasks.find((t) => t.id === child.parentTaskId);
    if (!parent) continue;
    rows.push({
      parentId: parent.id,
      parentTask: parent.title,
      subtaskId: child.id,
      subtask: child.title,
      status: child.status,
    });
  }
  return rows;
}

export function queryTopContributorsWorkload(db: PeaPodDatabase): ContributorWorkloadRow[] {
  const hoursByUser = new Map<string, number>();
  for (const log of db.workLogs) {
    hoursByUser.set(log.userId, (hoursByUser.get(log.userId) ?? 0) + log.hours);
  }

  return db.users
    .map((u) => {
      const profile = getUserWithProfile(db, u.id);
      const loggedHours = Math.round((hoursByUser.get(u.id) ?? 0) * 10) / 10;
      return {
        userId: u.id,
        memberName: profile?.fullName ?? u.email,
        role: profile?.primaryRole ?? 'Developer',
        loggedHours,
      };
    })
    .filter((r) => r.loggedHours > 0)
    .sort((a, b) => b.loggedHours - a.loggedHours);
}

export function queryUnloggedTasksAlert(db: PeaPodDatabase): UnloggedTaskRow[] {
  const loggedTaskIds = new Set(db.workLogs.map((w) => w.taskId));
  const archivedProjectIds = new Set(
    db.projects.filter((p) => p.status === 'ARCHIVED').map((p) => p.id)
  );

  return db.tasks
    .filter(
      (t) =>
        t.parentTaskId === null &&
        !archivedProjectIds.has(t.projectId) &&
        !loggedTaskIds.has(t.id)
    )
    .sort((a, b) => a.priority - b.priority || a.dueDate.localeCompare(b.dueDate))
    .map((t) => {
      const assignee = getUserWithProfile(db, t.assigneeId);
      return {
        taskId: t.id,
        projectId: t.projectId,
        taskTitle: t.title,
        assigneeName: assignee?.fullName ?? 'Unassigned',
        loggedHours: 0,
      };
    });
}

// === VALIDATION HELPERS ===

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateLoginForm(email: string, password: string): string | null {
  if (!email.trim()) return 'Email is required.';
  if (!validateEmail(email)) return 'Please enter a valid email address.';
  if (!password.trim() || password.trim().length < 4) {
    return 'Password must be at least 4 characters.';
  }
  return null;
}

export function validateSignUpForm(input: {
  fullName: string;
  jobTitle: string;
  email: string;
  password: string;
  confirmPassword: string;
}): string | null {
  if (!input.fullName.trim()) return 'Full name is required.';
  if (!input.jobTitle.trim()) return 'Job title is required.';
  if (!validateEmail(input.email)) return 'Please enter a valid email address.';
  if (input.password.length < 6) return 'Password must be at least 6 characters.';
  if (input.password !== input.confirmPassword) return 'Passwords do not match.';
  return null;
}

export function validateProjectForm(input: {
  title: string;
  startDate: string;
  endDate: string;
}): string | null {
  if (!input.title.trim()) return 'Project title is required.';
  if (!input.startDate) return 'Start date is required.';
  if (!input.endDate) return 'End date is required.';
  if (input.endDate < input.startDate) return 'End date must be on or after start date.';
  return null;
}

export function validateWorkLogForm(input: {
  hours: string;
  loggedDate: string;
  note: string;
}): string | null {
  const num = Number(input.hours);
  if (!input.hours.trim() || Number.isNaN(num) || num <= 0 || num > 24) {
    return 'Enter valid hours between 0.1 and 24.';
  }
  if (!input.loggedDate) return 'Work log date is required.';
  if (!input.note.trim()) return 'Add a short note for this work log.';
  return null;
}

export function validateProfileForm(input: {
  fullName: string;
  jobTitle: string;
  email: string;
}): string | null {
  if (!input.fullName.trim()) return 'Full name cannot be empty.';
  if (!input.jobTitle.trim()) return 'Job title cannot be empty.';
  if (!validateEmail(input.email)) return 'Enter a valid email address.';
  return null;
}
