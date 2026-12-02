'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { peapodApi } from '@/lib/api-client';
import { createSeedDatabase } from '@/lib/seed';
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
} from '@/lib/types';
import { LoginView, SignUpView } from './AuthViews';
import { GlobalHeader } from './GlobalHeader';
import { ProjectsHub } from './ProjectsHub';
import { TaskBoardView } from './TaskBoardView';
import { SqlAnalyticsView } from './SqlAnalyticsView';
import { ProfileView } from './ProfileView';

export function PeaPodApp() {
  const [db, setDb] = useState<PeaPodDatabase>(() => createSeedDatabase());
  const [currentUserId, setCurrentUserId] = useState<string>('usr-mina');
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

  // Hydrate persisted client DB & honor URL params (?view=login, ?autostart=1)
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const loadedDb = peapodApi.loadDatabase();
      setDb(loadedDb);

      const savedUser = peapodApi.loadSessionUserId();
      if (savedUser && loadedDb.users.some((u) => u.id === savedUser)) {
        setCurrentUserId(savedUser);
      }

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
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentUser = useMemo(() => {
    return (
      getUserWithProfile(db, currentUserId) ??
      getUserWithProfile(db, db.users[0]?.id ?? 'usr-mina')!
    );
  }, [db, currentUserId]);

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
    const res = await peapodApi.login(db, email, password);
    setDb(res.db);
    setCurrentUserId(res.userId);
    setActiveView('projects');
  };

  const handleSignUp = async (payload: {
    fullName: string;
    jobTitle: string;
    email: string;
    password: string;
  }) => {
    const res = await peapodApi.signUp(db, payload);
    setDb(res.db);
    setCurrentUserId(res.userId);
    setActiveView('projects');
  };

  const handleLogout = () => {
    peapodApi.saveSessionUserId(null);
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
    const nextDb = await peapodApi.updateUserProfile(db, currentUser.id, payload);
    setDb(nextDb);
  };

  // === Standalone Auth Views (Strictly NO Top Navigation Bar) ===
  if (activeView === 'login') {
    return (
      <LoginView
        onLogin={handleLogin}
        onSwitchToSignUp={() => setActiveView('signup')}
      />
    );
  }

  if (activeView === 'signup') {
    return (
      <SignUpView
        onSignUp={handleSignUp}
        onSwitchToLogin={() => setActiveView('login')}
      />
    );
  }

  // === Authenticated App Shell ===
  return (
    <div className="min-h-screen flex flex-col bg-canvas-cream text-on-surface">
      <GlobalHeader
        activeView={activeView}
        currentUser={currentUser}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      {activeView === 'projects' && (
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

      {activeView === 'board' && selectedProject && (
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

      {activeView === 'analytics' && (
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

      {activeView === 'profile' && (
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
