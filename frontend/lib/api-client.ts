import { createSeedDatabase } from './seed';
import type {
  PeaPodDatabase,
  Project,
  ProjectAccent,
  ProjectMember,
  ProjectRole,
  ProjectStatus,
  TagColor,
  Task,
  TaskChecklistItem,
  TaskPriority,
  TaskStatus,
  WorkLog,
} from './types';

export interface ApiClientConfig {
  baseUrl: string;
  mode: 'mock' | 'live';
}

const STORAGE_KEY = 'peapod_db_v1';
const SESSION_KEY = 'peapod_session_user_v1';

const ACCENTS: ProjectAccent[] = ['yellow', 'pink', 'teal', 'orange', 'blue'];

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export class PeaPodApiClient {
  public readonly config: ApiClientConfig;

  constructor(config?: Partial<ApiClientConfig>) {
    this.config = {
      baseUrl: config?.baseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api',
      mode:
        config?.mode ??
        (process.env.NEXT_PUBLIC_API_MODE === 'live' ? 'live' : 'mock'),
    };
  }

  private async liveFetch<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.config.baseUrl}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      ...init,
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as T;
  }

  loadDatabase(): PeaPodDatabase {
    if (typeof window === 'undefined') return createSeedDatabase();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as PeaPodDatabase;
      if (!parsed.projects || !parsed.tasks || !parsed.users) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      return parsed;
    } catch {
      return createSeedDatabase();
    }
  }

  saveDatabase(db: PeaPodDatabase): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors
    }
  }

  loadSessionUserId(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  }

  saveSessionUserId(userId: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      if (userId) {
        window.localStorage.setItem(SESSION_KEY, userId);
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  // POST /auth/login
  async login(
    db: PeaPodDatabase,
    email: string,
    password: string
  ): Promise<{ db: PeaPodDatabase; userId: string }> {
    if (this.config.mode === 'live') {
      const res = await this.liveFetch<{ userId: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return { db, userId: res.userId };
    }
    const normalized = email.trim().toLowerCase();
    const existing = db.users.find((u) => u.email.toLowerCase() === normalized);
    if (existing) {
      this.saveSessionUserId(existing.id);
      return { db, userId: existing.id };
    }
    // Sign in gracefully as a newly registered local user if unknown email
    const newId = generateId('usr');
    const nameGuess = normalized
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const nextDb: PeaPodDatabase = {
      ...db,
      users: [
        ...db.users,
        { id: newId, email: normalized, isActive: true, createdAt: new Date().toISOString() },
      ],
      userProfiles: [
        ...db.userProfiles,
        {
          userId: newId,
          fullName: nameGuess || 'Pod Member',
          jobTitle: 'Product Engineer',
          avatarUrl: '/avatars/mina.png',
        },
      ],
    };
    this.saveDatabase(nextDb);
    this.saveSessionUserId(newId);
    return { db: nextDb, userId: newId };
  }

  // POST /auth/signup
  async signUp(
    db: PeaPodDatabase,
    payload: { fullName: string; jobTitle: string; email: string; password: string }
  ): Promise<{ db: PeaPodDatabase; userId: string }> {
    if (this.config.mode === 'live') {
      const res = await this.liveFetch<{ userId: string }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return { db, userId: res.userId };
    }
    const normalized = payload.email.trim().toLowerCase();
    const existing = db.users.find((u) => u.email.toLowerCase() === normalized);
    if (existing) {
      const nextDb: PeaPodDatabase = {
        ...db,
        userProfiles: db.userProfiles.map((p) =>
          p.userId === existing.id
            ? { ...p, fullName: payload.fullName.trim(), jobTitle: payload.jobTitle.trim() }
            : p
        ),
      };
      this.saveDatabase(nextDb);
      this.saveSessionUserId(existing.id);
      return { db: nextDb, userId: existing.id };
    }
    const userId = generateId('usr');
    const nextDb: PeaPodDatabase = {
      ...db,
      users: [
        ...db.users,
        { id: userId, email: normalized, isActive: true, createdAt: new Date().toISOString() },
      ],
      userProfiles: [
        ...db.userProfiles,
        {
          userId,
          fullName: payload.fullName.trim(),
          jobTitle: payload.jobTitle.trim(),
          avatarUrl: '/avatars/mina.png',
        },
      ],
    };
    this.saveDatabase(nextDb);
    this.saveSessionUserId(userId);
    return { db: nextDb, userId };
  }

  // POST /projects
  async createProject(
    db: PeaPodDatabase,
    creatorUserId: string,
    payload: { title: string; startDate: string; endDate: string; status: ProjectStatus }
  ): Promise<{ db: PeaPodDatabase; project: Project }> {
    if (this.config.mode === 'live') {
      const project = await this.liveFetch<Project>('/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return { db: { ...db, projects: [project, ...db.projects] }, project };
    }
    const project: Project = {
      id: generateId('prj'),
      title: payload.title.trim(),
      startDate: payload.startDate,
      endDate: payload.endDate,
      status: payload.status,
      accentColor: ACCENTS[db.projects.length % ACCENTS.length],
    };
    const membership: ProjectMember = {
      id: generateId('pm'),
      projectId: project.id,
      userId: creatorUserId,
      role: 'Manager',
    };
    const nextDb: PeaPodDatabase = {
      ...db,
      projects: [project, ...db.projects],
      projectMembers: [...db.projectMembers, membership],
    };
    this.saveDatabase(nextDb);
    return { db: nextDb, project };
  }

  // POST /projects/:projectId/members
  async addProjectMember(
    db: PeaPodDatabase,
    projectId: string,
    email: string,
    role: ProjectRole
  ): Promise<{ db: PeaPodDatabase; error?: string }> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/projects/${projectId}/members`, {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      });
    }
    const normalized = email.trim().toLowerCase();
    let user = db.users.find((u) => u.email.toLowerCase() === normalized);
    let nextUsers = db.users;
    let nextProfiles = db.userProfiles;

    if (!user) {
      const newId = generateId('usr');
      const inferredName = normalized
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      user = {
        id: newId,
        email: normalized,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      nextUsers = [...db.users, user];
      nextProfiles = [
        ...db.userProfiles,
        {
          userId: newId,
          fullName: inferredName || 'New Teammate',
          jobTitle: role === 'Manager' ? 'Project Manager' : role === 'Developer' ? 'Software Developer' : 'Stakeholder',
          avatarUrl: '/avatars/noah.jpg',
        },
      ];
    }

    const alreadyMember = db.projectMembers.some(
      (pm) => pm.projectId === projectId && pm.userId === user!.id
    );
    if (alreadyMember) {
      return { db, error: 'This teammate is already a member of this project.' };
    }

    const nextDb: PeaPodDatabase = {
      ...db,
      users: nextUsers,
      userProfiles: nextProfiles,
      projectMembers: [
        ...db.projectMembers,
        { id: generateId('pm'), projectId, userId: user.id, role },
      ],
    };
    this.saveDatabase(nextDb);
    return { db: nextDb };
  }

  // PATCH /projects/:projectId/members/:membershipId
  async updateProjectMemberRole(
    db: PeaPodDatabase,
    projectId: string,
    membershipId: string,
    role: ProjectRole
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/projects/${projectId}/members/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      projectMembers: db.projectMembers.map((pm) =>
        pm.id === membershipId ? { ...pm, role } : pm
      ),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // DELETE /projects/:projectId/members/:membershipId
  async removeProjectMember(
    db: PeaPodDatabase,
    projectId: string,
    membershipId: string
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/projects/${projectId}/members/${membershipId}`, {
        method: 'DELETE',
      });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      projectMembers: db.projectMembers.filter((pm) => pm.id !== membershipId),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // POST /projects/:projectId/tasks
  async createTask(
    db: PeaPodDatabase,
    payload: {
      projectId: string;
      parentTaskId: string | null;
      assigneeId: string;
      title: string;
      priority: TaskPriority;
      status: TaskStatus;
      dueDate: string;
    }
  ): Promise<{ db: PeaPodDatabase; task: Task }> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/projects/${payload.projectId}/tasks`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    const nextNum = db.tasks.length + 41;
    const task: Task = {
      id: generateId('tsk'),
      code: `TSK-${nextNum}`,
      ...payload,
      title: payload.title.trim(),
    };
    const nextDb: PeaPodDatabase = {
      ...db,
      tasks: [...db.tasks, task],
    };
    this.saveDatabase(nextDb);
    return { db: nextDb, task };
  }

  // PATCH /tasks/:taskId
  async updateTaskStatus(
    db: PeaPodDatabase,
    taskId: string,
    status: TaskStatus
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      tasks: db.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // PATCH /tasks/:taskId/checklist/:itemId
  async toggleChecklistItem(
    db: PeaPodDatabase,
    taskId: string,
    itemId: string
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${taskId}/checklist/${itemId}`, { method: 'PATCH' });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      taskChecklist: db.taskChecklist.map((c) =>
        c.id === itemId ? { ...c, isCompleted: !c.isCompleted } : c
      ),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // POST /tasks/:taskId/checklist
  async addChecklistItem(
    db: PeaPodDatabase,
    taskId: string,
    label: string
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${taskId}/checklist`, {
        method: 'POST',
        body: JSON.stringify({ label }),
      });
    }
    const item: TaskChecklistItem = {
      id: generateId('chk'),
      taskId,
      label: label.trim(),
      isCompleted: false,
    };
    const nextDb: PeaPodDatabase = {
      ...db,
      taskChecklist: [...db.taskChecklist, item],
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // POST /tasks/:taskId/tags
  async addTagToTask(
    db: PeaPodDatabase,
    taskId: string,
    rawTagName: string
  ): Promise<PeaPodDatabase> {
    const clean = rawTagName.trim().toUpperCase().replace(/^#+/, '');
    if (!clean) return db;
    const formatted = `#${clean}`;

    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${taskId}/tags`, {
        method: 'POST',
        body: JSON.stringify({ name: formatted }),
      });
    }

    let tag = db.tags.find((t) => t.name.toUpperCase() === formatted);
    let nextTags = db.tags;
    if (!tag) {
      const palette: TagColor[] = ['yellow', 'blue', 'pink', 'teal', 'orange'];
      tag = {
        id: generateId('tag'),
        name: formatted,
        color: palette[db.tags.length % palette.length],
      };
      nextTags = [...db.tags, tag];
    }

    const exists = db.taskTags.some((tt) => tt.taskId === taskId && tt.tagId === tag!.id);
    if (exists) return db;

    const nextDb: PeaPodDatabase = {
      ...db,
      tags: nextTags,
      taskTags: [...db.taskTags, { taskId, tagId: tag.id }],
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // DELETE /tasks/:taskId/tags/:tagId
  async removeTagFromTask(
    db: PeaPodDatabase,
    taskId: string,
    tagId: string
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${taskId}/tags/${tagId}`, { method: 'DELETE' });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      taskTags: db.taskTags.filter((tt) => !(tt.taskId === taskId && tt.tagId === tagId)),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // POST /tasks/:taskId/work-logs
  async addWorkLog(
    db: PeaPodDatabase,
    payload: { taskId: string; userId: string; hours: number; loggedDate: string; note: string }
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch(`/tasks/${payload.taskId}/work-logs`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    const log: WorkLog = {
      id: generateId('wl'),
      taskId: payload.taskId,
      userId: payload.userId,
      hours: Math.round(payload.hours * 10) / 10,
      loggedDate: payload.loggedDate,
      note: payload.note.trim(),
    };
    const nextDb: PeaPodDatabase = {
      ...db,
      workLogs: [log, ...db.workLogs],
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }

  // PATCH /users/me/profile
  async updateUserProfile(
    db: PeaPodDatabase,
    userId: string,
    payload: { fullName: string; jobTitle: string; email: string; avatarUrl: string }
  ): Promise<PeaPodDatabase> {
    if (this.config.mode === 'live') {
      await this.liveFetch('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    }
    const nextDb: PeaPodDatabase = {
      ...db,
      users: db.users.map((u) =>
        u.id === userId ? { ...u, email: payload.email.trim().toLowerCase() } : u
      ),
      userProfiles: db.userProfiles.map((p) =>
        p.userId === userId
          ? {
              ...p,
              fullName: payload.fullName.trim(),
              jobTitle: payload.jobTitle.trim(),
              avatarUrl: payload.avatarUrl.trim() || p.avatarUrl,
            }
          : p
      ),
    };
    this.saveDatabase(nextDb);
    return nextDb;
  }
}

export const peapodApi = new PeaPodApiClient();
