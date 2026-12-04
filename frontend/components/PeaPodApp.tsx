'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { peapodApi } from '@/lib/api-client';
import { createSeedDatabase } from '@/lib/seed';
import { useAuthStore } from '@/stores/useAuthStore';
import {
  filterProjectTasks,
  getHubMetrics,
  getProjectSummary,
  getTaskDetail,
  getUserWithProfile,
  queryProjectProgressSummary,
  queryTaskHierarchyTree,
  queryTopContributorsWorkload,
  queryUnloggedTasksAlert,
} from '@/lib/domain';
import type {
  AppView,
  PeaPodDatabase,
  ProjectRole,
  ProjectStatus,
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

export function PeaPodApp() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const logout = useAuthStore((s) => s.logout);

  const [hasHydrated, setHasHydrated] = useState(false);
  const [db, setDb] = useState<PeaPodDatabase>(() => createSeedDatabase());
  const [activeView, setActiveView] = useState<AppView>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [boardFilters, setBoardFilters] = useState<TaskFilterState>({
    priority: 'ALL',
    status: 'ALL',
    tagIds: [],
    searchQuery: '',
  });

  // Bootstrap CSRF + hydrate live /api/v1/auth/me/ session & honor URL params
  useEffect(() => {
    let cancelled = false;

    hydrateAuth().finally(() => {
      if (!cancelled) {
        setHasHydrated(true);
      }
    });

    const loadedDb = peapodApi.loadDatabase();
    setDb(loadedDb);

    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const autostart = params.get('autostart');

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

    return () => {
      cancelled = true;
    };
  }, [hydrateAuth]);

  const currentUser = useMemo<UserWithProfile | null>(() => {
    if (!user) return null;
    const memberships = db.projectMembers.filter((m) => m.userId === user.id);
    let primaryRole: ProjectRole = 'Developer';
    if (memberships.some((m) => m.role === 'Manager')) {
      primaryRole = 'Manager';
    } else if (memberships[0]?.role) {
      primaryRole = memberships[0].role;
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
  }, [user, db.projectMembers]);

  const allUsers = useMemo(
    () =>
      db.users
        .map((u) => getUserWithProfile(db, u.id))
        .filter((u): u is NonNullable<typeof u> => u !== null),
    [db]
  );

  const hubMetrics = useMemo(() => getHubMetrics(db), [db]);

  const projectSummaries = useMemo(
    () => db.projects.map((p) => getProjectSummary(db, p)),
    [db]
  );

  const selectedProject = useMemo(
    () => db.projects.find((p) => p.id === selectedProjectId) ?? null,
    [db, selectedProjectId]
  );

  const effectiveBoardFilters = useMemo<TaskFilterState>(
    () => ({ ...boardFilters, searchQuery }),
    [boardFilters, searchQuery]
  );

  const boardTasks = useMemo(() => {
    if (!selectedProject) return [];
    return filterProjectTasks(db, selectedProject.id, effectiveBoardFilters);
  }, [db, selectedProject, effectiveBoardFilters]);

  const selectedTaskDetail = useMemo(() => {
    if (!selectedTaskId) return null;
    return getTaskDetail(db, selectedTaskId);
  }, [db, selectedTaskId]);

  const selectedProjectMembers = useMemo(() => {
    if (!selectedProject) return allUsers;
    const summary = getProjectSummary(db, selectedProject);
    const members = summary.members.map((m) => m.user);
    return members.length > 0 ? members : allUsers;
  }, [db, selectedProject, allUsers]);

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
    const projectTasks = db.tasks.filter(
      (t) => t.projectId === projectId && t.parentTaskId === null
    );
    if (focusTaskId) {
      setSelectedTaskId(focusTaskId);
    } else if (projectId === 'prj-sprout' && projectTasks.some((t) => t.id === 'tsk-42')) {
      // Open featured task matching Stitch Task Board screenshot on desktop
      setSelectedTaskId(
        typeof window !== 'undefined' && window.innerWidth >= 1280 ? 'tsk-42' : null
      );
    } else {
      setSelectedTaskId(
        typeof window !== 'undefined' && window.innerWidth >= 1280
          ? projectTasks[0]?.id ?? null
          : null
      );
    }
    setActiveView('board');
  };

  const handleCreateProject = async (payload: {
    title: string;
    startDate: string;
    endDate: string;
    status: ProjectStatus;
  }) => {
    if (!currentUser) return;
    const res = await peapodApi.createProject(db, currentUser.id, payload);
    setDb(res.db);
  };

  const handleAddMember = async (
    projectId: string,
    email: string,
    role: ProjectRole
  ) => {
    const res = await peapodApi.addProjectMember(db, projectId, email, role);
    setDb(res.db);
    return { error: res.error };
  };

  const handleUpdateMemberRole = async (
    projectId: string,
    membershipId: string,
    role: ProjectRole
  ) => {
    const nextDb = await peapodApi.updateProjectMemberRole(
      db,
      projectId,
      membershipId,
      role
    );
    setDb(nextDb);
  };

  const handleRemoveMember = async (projectId: string, membershipId: string) => {
    const nextDb = await peapodApi.removeProjectMember(db, projectId, membershipId);
    setDb(nextDb);
  };

  const handleCreateTask = async (payload: {
    projectId: string;
    parentTaskId: string | null;
    assigneeId: string;
    title: string;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string;
  }) => {
    const res = await peapodApi.createTask(db, payload);
    setDb(res.db);
    if (!payload.parentTaskId) {
      setSelectedTaskId(res.task.id);
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, status: TaskStatus) => {
    const nextDb = await peapodApi.updateTaskStatus(db, taskId, status);
    setDb(nextDb);
  };

  const handleToggleChecklistItem = async (taskId: string, itemId: string) => {
    const nextDb = await peapodApi.toggleChecklistItem(db, taskId, itemId);
    setDb(nextDb);
  };

  const handleAddChecklistItem = async (taskId: string, label: string) => {
    const nextDb = await peapodApi.addChecklistItem(db, taskId, label);
    setDb(nextDb);
  };

  const handleAddTagToTask = async (taskId: string, tagName: string) => {
    const nextDb = await peapodApi.addTagToTask(db, taskId, tagName);
    setDb(nextDb);
  };

  const handleRemoveTagFromTask = async (taskId: string, tagId: string) => {
    const nextDb = await peapodApi.removeTagFromTask(db, taskId, tagId);
    setDb(nextDb);
  };

  const handleAddWorkLog = async (payload: {
    taskId: string;
    hours: number;
    loggedDate: string;
    note: string;
  }) => {
    if (!currentUser) return;
    const nextDb = await peapodApi.addWorkLog(db, {
      ...payload,
      userId: currentUser.id,
    });
    setDb(nextDb);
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
          metrics={hubMetrics}
          projects={projectSummaries}
          allUsers={allUsers}
          searchQuery={searchQuery}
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
          allTags={db.tags}
          projectMembers={selectedProjectMembers}
          selectedTaskDetail={selectedTaskDetail}
          filters={effectiveBoardFilters}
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
