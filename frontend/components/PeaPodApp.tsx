'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { peapodApi } from '@/lib/api-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { extractErrorMessage } from '@/lib/api/errorUtils';
import {
  addProjectMember,
  createProject,
  fetchHubMetrics,
  fetchProjects,
  mapApiHubMetricsToDomain,
  mapApiProjectSummaryToDomain,
  removeProjectMember,
  updateProjectMemberRole,
} from '@/lib/api/projectsService';
import {
  addChecklistItem,
  addTagToTask,
  addWorkLog,
  createTask,
  fetchProjectTags,
  fetchProjectTasks,
  fetchTaskDetail,
  mapApiTagToDomain,
  mapApiTaskCardToDomain,
  mapApiTaskDetailToDomain,
  removeTagFromTask,
  toggleChecklistItem,
  updateTask,
} from '@/lib/api/tasksService';
import {
  formatRoleSummary,
  getProjectSummary,
  queryProjectProgressSummary,
  queryTaskHierarchyTree,
  queryTopContributorsWorkload,
  queryUnloggedTasksAlert,
} from '@/lib/domain';
import type {
  AppView,
  HubMetrics,
  PeaPodDatabase,
  ProjectRole,
  ProjectStatus,
  ProjectSummary,
  Tag,
  TaskCardView,
  TaskDetailView,
  TaskFilterState,
  TaskPriority,
  TaskStatus,
  UserWithProfile,
} from '@/lib/types';
import { LoginView, SignUpView } from './AuthViews';
import { PeaPodBrandBadge } from './PeaPodBrandBadge';
import { GlobalHeader } from './GlobalHeader';
import { ProjectsHub } from './ProjectsHub';
import { TaskBoardView } from './TaskBoardView';
import { SqlAnalyticsView } from './SqlAnalyticsView';
import { ProfileView } from './ProfileView';

const EMPTY_DB: PeaPodDatabase = {
  users: [],
  userProfiles: [],
  projects: [],
  projectMembers: [],
  tasks: [],
  taskChecklist: [],
  tags: [],
  taskTags: [],
  workLogs: [],
};

const EMPTY_HUB_METRICS: HubMetrics = {
  activeProjectsCount: 0,
  openTasksCount: 0,
  totalLoggedHours: 0,
};

export function PeaPodApp() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const logout = useAuthStore((s) => s.logout);

  const [hasHydrated, setHasHydrated] = useState(false);
  const [db, setDb] = useState<PeaPodDatabase>(EMPTY_DB);
  const [liveProjects, setLiveProjects] = useState<ProjectSummary[]>([]);
  const [liveMetrics, setLiveMetrics] = useState<HubMetrics>(EMPTY_HUB_METRICS);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [boardTasks, setBoardTasks] = useState<TaskCardView[]>([]);
  const [boardTags, setBoardTags] = useState<Tag[]>([]);
  const [selectedTaskDetail, setSelectedTaskDetail] = useState<TaskDetailView | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<AppView>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const prevSearchRef = useRef(searchQuery);
  const latestFetchIdRef = useRef(0);
  const latestBoardFetchIdRef = useRef(0);
  const latestTaskDetailFetchIdRef = useRef(0);
  const autoSelectFirstTaskRef = useRef(false);
  const [boardFilters, setBoardFilters] = useState<TaskFilterState>({
    priority: 'ALL',
    status: 'ALL',
    tagIds: [],
    searchQuery: '',
  });

  // Bootstrap CSRF + hydrate live /api/v1/auth/me/ session & honor URL params
  useEffect(() => {
    let cancelled = false;

    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const autostart = params.get('autostart');

    hydrateAuth().finally(() => {
      if (cancelled) return;
      if (autostart === '1') {
        setActiveView('projects');
      } else if (viewParam === 'login') {
        setActiveView('login');
      } else if (viewParam === 'signup') {
        setActiveView('signup');
      } else if (viewParam === 'analytics') {
        setActiveView('analytics');
      } else if (viewParam === 'profile') {
        setActiveView('profile');
      }
      setHasHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [hydrateAuth]);

  const loadProjectsHub = useCallback(async (query: string) => {
    const fetchId = ++latestFetchIdRef.current;
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const [projectsPage, metricsData] = await Promise.all([
        fetchProjects({ q: query.trim() || undefined }),
        fetchHubMetrics(),
      ]);
      if (latestFetchIdRef.current !== fetchId) return;
      setLiveProjects(projectsPage.results.map(mapApiProjectSummaryToDomain));
      setLiveMetrics(mapApiHubMetricsToDomain(metricsData));
    } catch (err) {
      if (latestFetchIdRef.current !== fetchId) return;
      setProjectsError(extractErrorMessage(err));
    } finally {
      if (latestFetchIdRef.current === fetchId) {
        setProjectsLoading(false);
      }
    }
  }, []);

  // Fetch live Projects Hub data on auth/view activation and debounced search (~250ms)
  useEffect(() => {
    if (!isAuthenticated) return;
    const view: AppView =
      activeView === 'login' || activeView === 'signup' ? 'projects' : activeView;
    if (view !== 'projects') return;

    const searchChanged = prevSearchRef.current !== searchQuery;
    prevSearchRef.current = searchQuery;
    const delayMs = searchChanged && searchQuery.trim() !== '' ? 250 : 0;

    const timer = window.setTimeout(() => {
      void loadProjectsHub(searchQuery);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, activeView, searchQuery, loadProjectsHub]);

  const currentUser = useMemo<UserWithProfile | null>(() => {
    if (!user) return null;
    const roles = liveProjects.flatMap((summary) =>
      summary.members.filter((m) => m.user.id === user.id).map((m) => m.role)
    );
    let primaryRole: ProjectRole = 'Developer';
    if (roles.some((r) => r === 'Manager')) {
      primaryRole = 'Manager';
    } else if (roles[0]) {
      primaryRole = roles[0];
    }

    return {
      id: user.id,
      email: user.email,
      isActive: user.is_active,
      createdAt: user.created_at,
      fullName: user.profile?.full_name || user.email,
      jobTitle: user.profile?.job_title || 'Member',
      avatarUrl: user.profile?.avatar_url || '',
      primaryRole,
    };
  }, [user, liveProjects]);

  const selectedProjectSummary = useMemo(
    () => liveProjects.find((p) => p.project.id === selectedProjectId) ?? null,
    [liveProjects, selectedProjectId]
  );

  const selectedProject = useMemo(
    () =>
      selectedProjectSummary?.project ??
      db.projects.find((p) => p.id === selectedProjectId) ??
      null,
    [selectedProjectSummary, db.projects, selectedProjectId]
  );

  const effectiveBoardFilters = useMemo<TaskFilterState>(
    () => ({ ...boardFilters, searchQuery }),
    [boardFilters, searchQuery]
  );

  const loadTaskBoard = useCallback(
    async (projectId: string, filters: TaskFilterState) => {
      const fetchId = ++latestBoardFetchIdRef.current;
      setBoardLoading(true);
      setBoardError(null);
      try {
        const [apiTasks, apiTags] = await Promise.all([
          fetchProjectTasks(projectId, {
            priority: filters.priority === 'ALL' ? undefined : filters.priority,
            status: filters.status === 'ALL' ? undefined : filters.status,
            tag_ids: filters.tagIds,
            q: filters.searchQuery.trim() || undefined,
          }),
          fetchProjectTags(projectId),
        ]);
        if (latestBoardFetchIdRef.current !== fetchId) return;
        const mappedTasks = apiTasks.map(mapApiTaskCardToDomain);
        setBoardTasks(mappedTasks);
        setBoardTags(apiTags.map(mapApiTagToDomain));

        if (autoSelectFirstTaskRef.current) {
          autoSelectFirstTaskRef.current = false;
          if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
            setSelectedTaskId(mappedTasks[0]?.task.id ?? null);
          }
        }
      } catch (err) {
        if (latestBoardFetchIdRef.current !== fetchId) return;
        setBoardError(extractErrorMessage(err));
      } finally {
        if (latestBoardFetchIdRef.current === fetchId) {
          setBoardLoading(false);
        }
      }
    },
    []
  );

  const loadTaskDetail = useCallback(async (projectId: string, taskId: string) => {
    const fetchId = ++latestTaskDetailFetchIdRef.current;
    try {
      const apiDetail = await fetchTaskDetail(projectId, taskId);
      if (latestTaskDetailFetchIdRef.current !== fetchId) return;
      setSelectedTaskDetail(mapApiTaskDetailToDomain(apiDetail));
    } catch (err) {
      if (latestTaskDetailFetchIdRef.current !== fetchId) return;
      setBoardError(extractErrorMessage(err));
    }
  }, []);

  // Fetch live Task Board data when board view or filters change
  useEffect(() => {
    if (!isAuthenticated || activeView !== 'board' || !selectedProjectId) return;
    const delayMs = effectiveBoardFilters.searchQuery.trim() !== '' ? 200 : 0;
    const timer = window.setTimeout(() => {
      void loadTaskBoard(selectedProjectId, effectiveBoardFilters);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, activeView, selectedProjectId, effectiveBoardFilters, loadTaskBoard]);

  // Fetch live Task Detail drawer payload when selectedTaskId changes
  useEffect(() => {
    if (!isAuthenticated || activeView !== 'board' || !selectedProjectId || !selectedTaskId) {
      return;
    }
    const timer = window.setTimeout(() => {
      void loadTaskDetail(selectedProjectId, selectedTaskId);
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, activeView, selectedProjectId, selectedTaskId, loadTaskDetail]);

  const activeTaskDetail =
    selectedTaskId && selectedTaskDetail?.task.id === selectedTaskId ? selectedTaskDetail : null;

  const selectedProjectMembers = useMemo(() => {
    if (selectedProjectSummary) {
      return selectedProjectSummary.members.map((m) => m.user);
    }
    if (!selectedProject) return [];
    const summary = getProjectSummary(db, selectedProject);
    return summary.members.map((m) => m.user);
  }, [selectedProjectSummary, selectedProject, db]);

  // Live SQL Analytics Views
  const sqlProjectProgress = useMemo(() => queryProjectProgressSummary(db), [db]);
  const sqlTaskHierarchy = useMemo(() => queryTaskHierarchyTree(db), [db]);
  const sqlContributors = useMemo(() => queryTopContributorsWorkload(db), [db]);
  const sqlUnloggedTasks = useMemo(() => queryUnloggedTasksAlert(db), [db]);

  // === Handlers ===

  const handleLogin = async (email: string, password: string) => {
    await login({ email, password });
    setActiveView('projects');
  };

  const handleSignUp = async (payload: {
    fullName: string;
    jobTitle: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => {
    await register({
      full_name: payload.fullName,
      job_title: payload.jobTitle,
      email: payload.email,
      password: payload.password,
      confirm_password: payload.confirmPassword,
    });
    setActiveView('projects');
  };

  const handleLogout = async () => {
    await logout();
    setSelectedProjectId(null);
    setSelectedTaskId(null);
    setSearchQuery('');
    prevSearchRef.current = '';
    setLiveProjects([]);
    setLiveMetrics(EMPTY_HUB_METRICS);
    setProjectsError(null);
    setProjectsLoading(false);
    setBoardTasks([]);
    setBoardTags([]);
    setSelectedTaskDetail(null);
    setBoardError(null);
    setBoardLoading(false);
    setActiveView('login');
  };

  const handleNavigate = (view: 'projects' | 'analytics' | 'profile') => {
    if (view !== 'projects') {
      setSelectedProjectId(null);
      setSelectedTaskId(null);
    }
    setActiveView(view);
  };

  const handleOpenBoard = (projectId: string, focusTaskId?: string) => {
    setSelectedProjectId(projectId);
    setBoardFilters({ priority: 'ALL', status: 'ALL', tagIds: [], searchQuery: '' });
    setSearchQuery('');
    setBoardTasks([]);
    setSelectedTaskDetail(null);
    setBoardError(null);
    if (focusTaskId) {
      autoSelectFirstTaskRef.current = false;
      setSelectedTaskId(focusTaskId);
    } else {
      autoSelectFirstTaskRef.current = true;
      setSelectedTaskId(null);
    }
    setActiveView('board');
  };

  const refreshProjectsAndMetricsSilently = useCallback(async (query: string) => {
    try {
      const [projectsPage, metricsData] = await Promise.all([
        fetchProjects({ q: query.trim() || undefined }),
        fetchHubMetrics(),
      ]);
      setLiveProjects(projectsPage.results.map(mapApiProjectSummaryToDomain));
      setLiveMetrics(mapApiHubMetricsToDomain(metricsData));
      setProjectsError(null);
    } catch {
      // Mutation succeeded and optimistic/response state is already reflected
    }
  }, []);

  const handleCreateProject = async (payload: {
    title: string;
    startDate: string;
    endDate: string;
    status: ProjectStatus;
  }) => {
    if (!currentUser) return;
    const created = await createProject({
      title: payload.title.trim(),
      start_date: payload.startDate,
      end_date: payload.endDate,
      status: payload.status,
    });
    const mapped = mapApiProjectSummaryToDomain(created);
    setLiveProjects((prev) => {
      const q = searchQuery.trim().toLowerCase();
      if (q && !mapped.project.title.toLowerCase().includes(q)) {
        return prev;
      }
      return [mapped, ...prev.filter((p) => p.project.id !== mapped.project.id)];
    });
    await refreshProjectsAndMetricsSilently(searchQuery);
  };

  const handleAddMember = async (
    projectId: string,
    email: string,
    role: ProjectRole
  ): Promise<{ error?: string }> => {
    try {
      const apiMember = await addProjectMember(projectId, {
        email: email.trim(),
        role,
      });
      const mappedMember = {
        membershipId: apiMember.membership_id,
        role: apiMember.role,
        user: {
          id: apiMember.user.id,
          email: apiMember.user.email,
          isActive: apiMember.user.is_active,
          createdAt: apiMember.user.created_at,
          fullName: apiMember.user.full_name,
          jobTitle: apiMember.user.job_title,
          avatarUrl: apiMember.user.avatar_url,
          primaryRole: apiMember.role,
        },
      };
      setLiveProjects((prev) =>
        prev.map((summary) => {
          if (summary.project.id !== projectId) return summary;
          const nextMembers = [...summary.members, mappedMember];
          return {
            ...summary,
            members: nextMembers,
            roleSummaryLabel: formatRoleSummary(nextMembers.map((m) => m.role)),
          };
        })
      );
      await refreshProjectsAndMetricsSilently(searchQuery);
      return {};
    } catch (err) {
      return { error: extractErrorMessage(err) };
    }
  };

  const handleUpdateMemberRole = async (
    projectId: string,
    membershipId: string,
    role: ProjectRole
  ) => {
    const updatedMember = await updateProjectMemberRole(projectId, membershipId, {
      role,
    });
    setLiveProjects((prev) =>
      prev.map((summary) => {
        if (summary.project.id !== projectId) return summary;
        const nextMembers = summary.members.map((m) =>
          m.membershipId === membershipId
            ? {
                ...m,
                role: updatedMember.role,
                user: { ...m.user, primaryRole: updatedMember.role },
              }
            : m
        );
        return {
          ...summary,
          members: nextMembers,
          roleSummaryLabel: formatRoleSummary(nextMembers.map((m) => m.role)),
        };
      })
    );
    await refreshProjectsAndMetricsSilently(searchQuery);
  };

  const handleRemoveMember = async (projectId: string, membershipId: string) => {
    await removeProjectMember(projectId, membershipId);
    setLiveProjects((prev) =>
      prev.map((summary) => {
        if (summary.project.id !== projectId) return summary;
        const nextMembers = summary.members.filter(
          (m) => m.membershipId !== membershipId
        );
        return {
          ...summary,
          members: nextMembers,
          roleSummaryLabel: formatRoleSummary(nextMembers.map((m) => m.role)),
        };
      })
    );
    await refreshProjectsAndMetricsSilently(searchQuery);
  };

  const refreshBoardAndHub = useCallback(
    async (projectId: string, activeTaskId: string | null) => {
      await Promise.all([
        loadTaskBoard(projectId, effectiveBoardFilters),
        activeTaskId ? loadTaskDetail(projectId, activeTaskId) : Promise.resolve(),
        refreshProjectsAndMetricsSilently(searchQuery),
      ]);
    },
    [loadTaskBoard, loadTaskDetail, effectiveBoardFilters, refreshProjectsAndMetricsSilently, searchQuery]
  );

  const handleCreateTask = async (payload: {
    projectId: string;
    parentTaskId: string | null;
    assigneeId: string;
    title: string;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string;
  }) => {
    const created = await createTask(payload.projectId, {
      title: payload.title.trim(),
      priority: payload.priority,
      status: payload.status,
      due_date: payload.dueDate,
      assignee_id: payload.assigneeId || null,
      parent_task_id: payload.parentTaskId,
    });
    const nextSelectedId = payload.parentTaskId ? selectedTaskId : created.id;
    if (!payload.parentTaskId) {
      setSelectedTaskId(created.id);
    }
    await refreshBoardAndHub(payload.projectId, nextSelectedId);
  };

  const handleUpdateTaskStatus = async (taskId: string, status: TaskStatus) => {
    if (!selectedProjectId) return;
    await updateTask(selectedProjectId, taskId, { status });
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleToggleChecklistItem = async (taskId: string, itemId: string) => {
    if (!selectedProjectId) return;
    await toggleChecklistItem(selectedProjectId, taskId, itemId);
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleAddChecklistItem = async (taskId: string, label: string) => {
    if (!selectedProjectId) return;
    await addChecklistItem(selectedProjectId, taskId, { label: label.trim() });
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleAddTagToTask = async (taskId: string, tagName: string) => {
    if (!selectedProjectId) return;
    await addTagToTask(selectedProjectId, taskId, { name: tagName.trim() });
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleRemoveTagFromTask = async (taskId: string, tagId: string) => {
    if (!selectedProjectId) return;
    await removeTagFromTask(selectedProjectId, taskId, tagId);
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleAddWorkLog = async (payload: {
    taskId: string;
    hours: number;
    loggedDate: string;
    note: string;
  }) => {
    if (!currentUser || !selectedProjectId) return;
    await addWorkLog(selectedProjectId, payload.taskId, {
      hours: payload.hours,
      logged_date: payload.loggedDate,
      note: payload.note.trim(),
    });
    await refreshBoardAndHub(selectedProjectId, selectedTaskId);
  };

  const handleSaveProfile = async (payload: {
    fullName: string;
    jobTitle: string;
    email: string;
    avatarUrl: string;
  }) => {
    if (!currentUser) return;
    const nextDb = await peapodApi.updateUserProfile(db, currentUser.id, payload);
    setDb(nextDb);
  };

  // === Initial Session Hydration State ===
  if (!hasHydrated && isLoading) {
    return (
      <div className="min-h-screen bg-canvas-cream text-on-surface flex items-center justify-center p-6 sm:p-8">
        <div
          role="status"
          aria-live="polite"
          className="w-full max-w-sm flex flex-col items-center gap-6"
        >
          <PeaPodBrandBadge size="auth" />
          <div className="nb-shadow w-full bg-surface-white border-[4px] border-ink-black rounded-md px-6 py-5 text-center">
            <p className="font-label text-[13px] leading-[18px] font-bold uppercase tracking-[0.5px]">
              CHECKING SESSION...
            </p>
          </div>
        </div>
      </div>
    );
  }

  // === Standalone Auth Views (Strictly NO Top Navigation Bar) ===
  if (!isAuthenticated || !currentUser) {
    if (activeView === 'signup') {
      return (
        <SignUpView
          onSignUp={handleSignUp}
          onSwitchToLogin={() => setActiveView('login')}
        />
      );
    }

    return (
      <LoginView
        onLogin={handleLogin}
        onSwitchToSignUp={() => setActiveView('signup')}
      />
    );
  }

  const effectiveView: AppView =
    activeView === 'login' || activeView === 'signup' ? 'projects' : activeView;

  // === Authenticated App Shell ===
  return (
    <div className="min-h-screen flex flex-col bg-canvas-cream text-on-surface">
      <GlobalHeader
        activeView={effectiveView}
        currentUser={currentUser}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      {effectiveView === 'projects' && (
        <ProjectsHub
          metrics={liveMetrics}
          projects={liveProjects}
          searchQuery={searchQuery}
          isLoading={projectsLoading}
          error={projectsError}
          onRetry={() => void loadProjectsHub(searchQuery)}
          onClearSearch={() => setSearchQuery('')}
          onOpenBoard={(projectId) => handleOpenBoard(projectId)}
          onCreateProject={handleCreateProject}
          onAddMember={handleAddMember}
          onUpdateMemberRole={handleUpdateMemberRole}
          onRemoveMember={handleRemoveMember}
        />
      )}

      {effectiveView === 'board' && selectedProject && (
        <TaskBoardView
          project={selectedProject}
          tasks={boardTasks}
          allTags={boardTags}
          projectMembers={selectedProjectMembers}
          selectedTaskDetail={activeTaskDetail}
          filters={effectiveBoardFilters}
          isLoading={boardLoading}
          error={boardError}
          onRetry={() => void loadTaskBoard(selectedProject.id, effectiveBoardFilters)}
          onFiltersChange={(next) => {
            setBoardFilters(next);
            if (next.searchQuery !== searchQuery) setSearchQuery(next.searchQuery);
          }}
          onBackToProjects={() => {
            setSelectedProjectId(null);
            setSelectedTaskId(null);
            setActiveView('projects');
          }}
          onSelectTask={setSelectedTaskId}
          onUpdateTaskStatus={handleUpdateTaskStatus}
          onCreateTask={handleCreateTask}
          onToggleChecklistItem={handleToggleChecklistItem}
          onAddChecklistItem={handleAddChecklistItem}
          onAddTagToTask={handleAddTagToTask}
          onRemoveTagFromTask={handleRemoveTagFromTask}
          onAddWorkLog={handleAddWorkLog}
        />
      )}

      {effectiveView === 'analytics' && (
        <SqlAnalyticsView
          projectProgress={sqlProjectProgress}
          taskHierarchy={sqlTaskHierarchy}
          contributorsWorkload={sqlContributors}
          unloggedTasks={sqlUnloggedTasks}
          onInspectUnloggedTask={(projectId, taskId) =>
            handleOpenBoard(projectId, taskId)
          }
        />
      )}

      {effectiveView === 'profile' && (
        <ProfileView
          key={currentUser.id}
          currentUser={currentUser}
          onBackToProjects={() => setActiveView('projects')}
          onSaveProfile={handleSaveProfile}
        />
      )}
    </div>
  );
}
