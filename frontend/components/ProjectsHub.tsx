'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Plus,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { extractErrorMessage } from '@/lib/api/errorUtils';
import {
  formatDateRange,
  formatHours,
  validateEmail,
  validateProjectForm,
} from '@/lib/domain';
import type {
  HubMetrics,
  ProjectAccent,
  ProjectRole,
  ProjectStatus,
  ProjectSummary,
  UserWithProfile,
} from '@/lib/types';

interface ProjectsHubProps {
  metrics: HubMetrics;
  projects: ProjectSummary[];
  allUsers?: UserWithProfile[];
  searchQuery: string;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClearSearch: () => void;
  onOpenBoard: (projectId: string) => void;
  onCreateProject: (payload: {
    title: string;
    startDate: string;
    endDate: string;
    status: ProjectStatus;
  }) => Promise<void>;
  onAddMember: (
    projectId: string,
    email: string,
    role: ProjectRole
  ) => Promise<{ error?: string }>;
  onUpdateMemberRole: (
    projectId: string,
    membershipId: string,
    role: ProjectRole
  ) => Promise<void>;
  onRemoveMember: (projectId: string, membershipId: string) => Promise<void>;
}

const ACCENT_BG: Record<ProjectAccent, string> = {
  yellow: 'bg-sunny-yellow',
  pink: 'bg-hot-pink',
  teal: 'bg-retro-teal',
  orange: 'bg-electric-orange',
  blue: 'bg-cornflower-blue',
};

const HOURS_TINT: Record<ProjectAccent, string> = {
  yellow: 'bg-hot-pink-tint',
  pink: 'bg-sunny-yellow-tint',
  teal: 'bg-hot-pink-tint',
  orange: 'bg-retro-teal-tint',
  blue: 'bg-cornflower-blue-tint',
};

const ROLE_BG: Record<ProjectRole, string> = {
  Manager: 'bg-sunny-yellow',
  Developer: 'bg-retro-teal',
  Viewer: 'bg-cornflower-blue',
};

export function ProjectsHub({
  metrics,
  projects,
  allUsers = [],
  searchQuery,
  isLoading = false,
  error = null,
  onRetry,
  onClearSearch,
  onOpenBoard,
  onCreateProject,
  onAddMember,
  onUpdateMemberRole,
  onRemoveMember,
}: ProjectsHubProps) {
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [membersProjectId, setMembersProjectId] = useState<string | null>(null);

  // New Project form state
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [projectError, setProjectError] = useState<string | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);

  // Members Modal state
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<ProjectRole>('Developer');
  const [memberError, setMemberError] = useState<string | null>(null);
  const [addingMember, setAddingMember] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  const selectedProjectForMembers =
    projects.find((p) => p.project.id === membersProjectId) ?? null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNewProjectOpen(false);
        setMembersProjectId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hasSearchQuery = searchQuery.trim().length > 0;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingProject) return;
    const err = validateProjectForm({ title, startDate, endDate });
    if (err) {
      setProjectError(err);
      return;
    }
    setProjectError(null);
    setCreatingProject(true);
    try {
      await onCreateProject({ title, startDate, endDate, status });
      setTitle('');
      setStartDate('2026-12-01');
      setEndDate('2026-12-30');
      setStatus('ACTIVE');
      setNewProjectOpen(false);
    } catch (submitErr) {
      setProjectError(extractErrorMessage(submitErr));
    } finally {
      setCreatingProject(false);
    }
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectForMembers || addingMember) return;
    if (!validateEmail(memberEmail)) {
      setMemberError('Enter a valid teammate email address.');
      return;
    }
    setMemberError(null);
    setAddingMember(true);
    try {
      const res = await onAddMember(
        selectedProjectForMembers.project.id,
        memberEmail,
        memberRole
      );
      if (res.error) {
        setMemberError(res.error);
        return;
      }
      setMemberEmail('');
      setMemberRole('Developer');
    } catch (submitErr) {
      setMemberError(extractErrorMessage(submitErr));
    } finally {
      setAddingMember(false);
    }
  };

  const handleUpdateRole = async (
    projectId: string,
    membershipId: string,
    nextRole: ProjectRole
  ) => {
    setMemberError(null);
    setUpdatingMemberId(membershipId);
    try {
      await onUpdateMemberRole(projectId, membershipId, nextRole);
    } catch (err) {
      setMemberError(extractErrorMessage(err));
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMemberClick = async (projectId: string, membershipId: string) => {
    setMemberError(null);
    setUpdatingMemberId(membershipId);
    try {
      await onRemoveMember(projectId, membershipId);
    } catch (err) {
      setMemberError(extractErrorMessage(err));
    } finally {
      setUpdatingMemberId(null);
    }
  };

  return (
    <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 sm:gap-8">
      {/* Top Row: Heading + Summary Pills + New Project Button */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-[28px] sm:text-[36px] leading-[32px] sm:leading-[40px] font-bold uppercase tracking-tight">
            PROJECT PODS
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="nb-shadow-xs inline-flex items-center gap-1.5 bg-sunny-yellow border-[3px] border-ink-black rounded-full px-3.5 py-1 font-label text-[12px] font-bold uppercase tracking-[0.5px] tabular-nums whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{metrics.activeProjectsCount} ACTIVE PROJECTS</span>
            </span>
            <span className="nb-shadow-xs inline-flex items-center gap-1.5 bg-hot-pink border-[3px] border-ink-black rounded-full px-3.5 py-1 font-label text-[12px] font-bold uppercase tracking-[0.5px] tabular-nums whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{metrics.openTasksCount} OPEN TASKS</span>
            </span>
            <span className="nb-shadow-xs inline-flex items-center gap-1.5 bg-retro-teal border-[3px] border-ink-black rounded-full px-3.5 py-1 font-label text-[12px] font-bold uppercase tracking-[0.5px] tabular-nums whitespace-nowrap">
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{formatHours(metrics.totalLoggedHours).toUpperCase()} LOGGED</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setProjectError(null);
            setNewProjectOpen(true);
          }}
          className="nb-btn nb-shadow-sm inline-flex items-center gap-1.5 bg-electric-orange border-[3px] border-ink-black rounded px-5 py-2.5 font-label text-[13px] font-bold uppercase tracking-[0.5px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" aria-hidden="true" />
          <span>NEW PROJECT</span>
        </button>
      </section>

      {/* Error Banner */}
      {error && (
        <section
          role="alert"
          className="nb-shadow bg-error-red/20 border-[3px] border-ink-black rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
            <p className="font-body text-[14px] font-semibold text-on-surface">
              {error}
            </p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="nb-btn nb-shadow-xs inline-flex items-center gap-1.5 bg-sunny-yellow border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase tracking-[0.5px] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>RETRY</span>
            </button>
          )}
        </section>
      )}

      {/* Project Cards Grid */}
      {isLoading && projects.length === 0 ? (
        <section
          role="status"
          aria-live="polite"
          aria-label="Loading project pods"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md p-5 flex flex-col gap-5 animate-pulse"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 flex flex-col gap-2">
                  <div className="h-6 w-3/4 bg-neutral-tint border-2 border-ink-black rounded" />
                  <div className="h-4 w-1/2 bg-canvas-cream border-2 border-ink-black rounded" />
                </div>
                <div className="h-6 w-20 bg-retro-teal/40 border-2 border-ink-black rounded-full shrink-0" />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-24 bg-neutral-tint rounded" />
                  <div className="h-3.5 w-10 bg-neutral-tint rounded" />
                </div>
                <div className="h-3.5 w-full bg-canvas-cream border-[2.5px] border-ink-black rounded-full" />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-neutral-tint border-2 border-ink-black" />
                  <div className="h-3.5 w-24 bg-neutral-tint rounded" />
                </div>
                <div className="h-6 w-14 bg-sunny-yellow-tint border-2 border-ink-black rounded-full" />
              </div>

              <div className="pt-4 border-t-[2.5px] border-ink-black flex items-center gap-2.5 mt-auto">
                <div className="h-9 flex-1 bg-sunny-yellow/50 border-[3px] border-ink-black rounded" />
                <div className="h-9 w-24 bg-canvas-cream border-[3px] border-ink-black rounded" />
              </div>
            </div>
          ))}
        </section>
      ) : !error && projects.length === 0 ? (
        <section className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md p-10 text-center flex flex-col items-center gap-4">
          <p className="font-headline text-[20px] font-bold uppercase">
            {hasSearchQuery ? 'NO MATCHING PROJECT PODS' : 'NO PROJECT PODS YET'}
          </p>
          <p className="font-body text-[14px] text-muted-ink max-w-md">
            {hasSearchQuery
              ? `No project matched "${searchQuery.trim()}". Clear your search or spin up a fresh pod for your team.`
              : 'You are not part of any project pods yet. Spin up your first pod to organize tasks and collaborate with your team.'}
          </p>
          <div className="flex items-center gap-3">
            {hasSearchQuery && (
              <button
                type="button"
                onClick={onClearSearch}
                className="nb-btn nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase cursor-pointer"
              >
                CLEAR SEARCH
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setProjectError(null);
                setNewProjectOpen(true);
              }}
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase cursor-pointer"
            >
              + NEW PROJECT
            </button>
          </div>
        </section>
      ) : projects.length > 0 ? (
        <section
          aria-label="Project pods grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {projects.map((item, idx) => {
            const { project, completionPct, totalHours, members, roleSummaryLabel } = item;
            const statusBg =
              project.status === 'COMPLETED'
                ? 'bg-cornflower-blue'
                : project.status === 'ARCHIVED'
                  ? 'bg-neutral-tint'
                  : 'bg-retro-teal';

            return (
              <motion.article
                key={project.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: idx * 0.03 }}
                className="nb-shadow nb-card-hover bg-surface-white border-[3px] border-ink-black rounded-md p-5 flex flex-col gap-5"
              >
                {/* Header: Title + Status Pill */}
                <header className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-headline text-[20px] leading-[26px] font-bold uppercase text-on-surface truncate">
                      {project.title}
                    </h2>
                    <p className="font-body text-[14px] text-muted-ink mt-0.5 tabular-nums">
                      {formatDateRange(project.startDate, project.endDate)}
                    </p>
                  </div>
                  <span
                    className={`nb-shadow-xs inline-flex items-center gap-1 ${statusBg} border-[2.5px] border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase tracking-[0.5px] whitespace-nowrap shrink-0`}
                  >
                    {project.status === 'COMPLETED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{project.status}</span>
                  </span>
                </header>

                {/* Progress Bar */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-[11px] font-bold uppercase tracking-[0.5px]">
                      COMPLETION
                    </span>
                    <span className="font-label text-[13px] font-bold tabular-nums">
                      {completionPct}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={completionPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${project.title} completion`}
                    className="h-3.5 w-full bg-surface-white border-[2.5px] border-ink-black rounded-full overflow-hidden"
                  >
                    <div
                      className={`h-full ${ACCENT_BG[project.accentColor]} border-r-[2.5px] border-ink-black transition-all duration-200`}
                      style={{
                        width: `${completionPct}%`,
                        borderRightWidth: completionPct === 0 || completionPct === 100 ? 0 : 2.5,
                      }}
                    />
                  </div>
                </div>

                {/* Members Avatars + Role Breakdown + Hours Pill */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex items-center -space-x-2 shrink-0">
                      {members.slice(0, 4).map((m) => (
                        <AvatarBadge
                          key={m.membershipId}
                          src={m.user.avatarUrl}
                          alt={m.user.fullName}
                          size="sm"
                        />
                      ))}
                    </div>
                    <span className="font-label text-[11px] font-bold uppercase text-muted-ink truncate">
                      {roleSummaryLabel}
                    </span>
                  </div>
                  <span
                    className={`nb-shadow-xs ${HOURS_TINT[project.accentColor]} border-[2.5px] border-ink-black rounded-full px-3 py-0.5 font-label text-[12px] font-bold uppercase tabular-nums whitespace-nowrap shrink-0`}
                  >
                    {formatHours(totalHours).toUpperCase()}
                  </span>
                </div>

                {/* Footer Actions */}
                <footer className="pt-4 border-t-[2.5px] border-ink-black flex items-center gap-2.5 mt-auto">
                  <button
                    type="button"
                    onClick={() => onOpenBoard(project.id)}
                    aria-label={`Open board for ${project.title}`}
                    className="nb-btn nb-shadow-xs flex-1 bg-sunny-yellow border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase tracking-[0.5px] whitespace-nowrap cursor-pointer"
                  >
                    OPEN BOARD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMemberError(null);
                      setMemberEmail('');
                      setMembersProjectId(project.id);
                    }}
                    aria-label={`Manage members for ${project.title}`}
                    className="nb-btn nb-shadow-xs bg-surface-white hover:bg-hot-pink-tint border-[3px] border-ink-black rounded px-3.5 py-2 font-label text-[12px] font-bold uppercase tracking-[0.5px] whitespace-nowrap cursor-pointer"
                  >
                    MEMBERS
                  </button>
                </footer>
              </motion.article>
            );
          })}
        </section>
      ) : null}

      {/* + NEW PROJECT MODAL */}
      {newProjectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewProjectOpen(false);
          }}
          className="fixed inset-0 z-50 bg-ink-black/45 flex items-center justify-center p-4 sm:p-6"
        >
          <div className="nb-shadow bg-canvas-cream border-[4px] border-ink-black rounded-md max-w-lg w-full overflow-hidden">
            <div className="bg-electric-orange border-b-[3px] border-ink-black px-6 py-4 flex items-center justify-between gap-4">
              <h2
                id="new-project-modal-title"
                className="font-headline text-[20px] font-bold uppercase"
              >
                CREATE NEW PROJECT POD
              </h2>
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                aria-label="Close new project modal"
                className="nb-btn nb-shadow-xs w-9 h-9 bg-surface-white border-[3px] border-ink-black rounded inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} noValidate className="p-6 flex flex-col gap-4">
              {projectError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 bg-error-red/20 border-[3px] border-ink-black rounded px-3.5 py-2 text-[13px] font-semibold"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{projectError}</span>
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                  PROJECT TITLE
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Mobile Checkout Refresh"
                  required
                  className="nb-shadow-xs w-full bg-surface-white border-[3px] border-ink-black rounded px-3.5 py-2.5 font-body text-[14px] focus:outline-none focus:bg-sunny-yellow-tint"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                    START DATE
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="nb-shadow-xs w-full bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[14px] tabular-nums focus:outline-none focus:bg-sunny-yellow-tint"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                    END DATE
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="nb-shadow-xs w-full bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[14px] tabular-nums focus:outline-none focus:bg-sunny-yellow-tint"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                  STATUS
                </span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="nb-shadow-xs w-full bg-surface-white border-[3px] border-ink-black rounded px-3.5 py-2.5 font-label text-[13px] font-bold uppercase focus:outline-none"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={creatingProject}
                  onClick={() => setNewProjectOpen(false)}
                  className="nb-btn nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={creatingProject}
                  className="nb-btn nb-shadow-sm bg-sunny-yellow border-[3px] border-ink-black rounded px-5 py-2 font-label text-[13px] font-bold uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {creatingProject ? 'CREATING...' : 'CREATE PROJECT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROJECT-SCOPED MEMBERS MODAL (Strictly NO hourly rates) */}
      {selectedProjectForMembers && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-project-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMembersProjectId(null);
          }}
          className="fixed inset-0 z-50 bg-ink-black/45 flex items-center justify-center p-4 sm:p-6"
        >
          <div className="nb-shadow bg-canvas-cream border-[4px] border-ink-black rounded-md max-w-2xl w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-hot-pink border-b-[3px] border-ink-black px-6 py-4 flex items-center justify-between gap-4 shrink-0">
              <h2
                id="modal-project-title"
                className="font-headline text-[18px] sm:text-[20px] font-bold uppercase"
              >
                PROJECT MEMBERS — {selectedProjectForMembers.project.title}
              </h2>
              <button
                type="button"
                onClick={() => setMembersProjectId(null)}
                aria-label="Close project members modal"
                className="nb-btn nb-shadow-xs w-9 h-9 bg-surface-white border-[3px] border-ink-black rounded inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6 flex flex-col gap-5 overflow-y-auto">
              {/* + ADD MEMBER ROW */}
              <form
                onSubmit={handleAddMemberSubmit}
                noValidate
                className="bg-sunny-yellow-tint border-[3px] border-ink-black rounded p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="email"
                    list={allUsers.length > 0 ? 'peapod-teammates' : undefined}
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Add teammate email (e.g., samir@peapod.app)..."
                    aria-label="Teammate email"
                    className="flex-1 min-w-[180px] bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[14px] focus:outline-none"
                  />
                  {allUsers.length > 0 && (
                    <datalist id="peapod-teammates">
                      {allUsers.map((u) => (
                        <option key={u.id} value={u.email}>
                          {u.fullName} — {u.jobTitle}
                        </option>
                      ))}
                    </datalist>
                  )}
                  <select
                    aria-label="Select project role"
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as ProjectRole)}
                    className="bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-label text-[12px] font-bold uppercase focus:outline-none"
                  >
                    <option value="Manager">Manager</option>
                    <option value="Developer">Developer</option>
                    <option value="Viewer">Viewer</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="nb-btn nb-shadow-xs bg-retro-teal border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {addingMember ? 'ADDING...' : '+ ADD MEMBER'}
                  </button>
                </div>

                {memberError && (
                  <p role="alert" className="text-[12px] font-semibold text-ink-black flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{memberError}</span>
                  </p>
                )}
              </form>

              {/* Scoped Members List */}
              <div className="flex flex-col gap-3">
                {selectedProjectForMembers.members.length === 0 ? (
                  <p className="font-body text-[14px] text-muted-ink text-center py-6 bg-surface-white border-[3px] border-ink-black rounded">
                    No members assigned to this pod yet. Add a teammate above.
                  </p>
                ) : (
                  selectedProjectForMembers.members.map((m) => (
                    <div
                      key={m.membershipId}
                      className="flex flex-wrap items-center justify-between gap-3 bg-surface-white border-[3px] border-ink-black rounded p-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge src={m.user.avatarUrl} alt={m.user.fullName} size="lg" />
                        <div className="min-w-0">
                          <p className="font-title text-[15px] font-semibold text-on-surface truncate">
                            {m.user.fullName}
                          </p>
                          <p className="font-body text-[13px] text-muted-ink truncate">
                            {m.user.jobTitle} · {m.user.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <select
                          aria-label={`Change role for ${m.user.fullName}`}
                          value={m.role}
                          disabled={updatingMemberId === m.membershipId}
                          onChange={(e) =>
                            void handleUpdateRole(
                              selectedProjectForMembers.project.id,
                              m.membershipId,
                              e.target.value as ProjectRole
                            )
                          }
                          className={`nb-shadow-xs ${ROLE_BG[m.role]} border-2 border-ink-black rounded-full px-3 py-1 font-label text-[12px] font-bold uppercase cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed`}
                        >
                          <option value="Manager">Manager</option>
                          <option value="Developer">Developer</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          disabled={updatingMemberId === m.membershipId}
                          onClick={() =>
                            void handleRemoveMemberClick(
                              selectedProjectForMembers.project.id,
                              m.membershipId
                            )
                          }
                          aria-label={`Remove ${m.user.fullName} from ${selectedProjectForMembers.project.title}`}
                          className="nb-btn nb-shadow-xs w-8 h-8 bg-surface-white hover:bg-hot-pink border-2 border-ink-black rounded inline-flex items-center justify-center cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <X className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
