'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckSquare,
  CornerDownRight,
  Plus,
  X,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { extractErrorMessage } from '@/lib/api/errorUtils';
import { formatHours, formatShortDate, validateWorkLogForm } from '@/lib/domain';
import type {
  Project,
  Tag,
  TagColor,
  TaskCardView,
  TaskDetailView,
  TaskFilterState,
  TaskPriority,
  TaskStatus,
  UserWithProfile,
} from '@/lib/types';

interface TaskBoardViewProps {
  project: Project;
  tasks: TaskCardView[];
  allTags: Tag[];
  projectMembers: UserWithProfile[];
  selectedTaskDetail: TaskDetailView | null;
  filters: TaskFilterState;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onFiltersChange: (next: TaskFilterState) => void;
  onBackToProjects: () => void;
  onSelectTask: (taskId: string | null) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onCreateTask: (payload: {
    projectId: string;
    parentTaskId: string | null;
    assigneeId: string;
    title: string;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string;
  }) => Promise<void>;
  onToggleChecklistItem: (taskId: string, itemId: string) => Promise<void>;
  onAddChecklistItem: (taskId: string, label: string) => Promise<void>;
  onAddTagToTask: (taskId: string, tagName: string) => Promise<void>;
  onRemoveTagFromTask: (taskId: string, tagId: string) => Promise<void>;
  onAddWorkLog: (payload: {
    taskId: string;
    hours: number;
    loggedDate: string;
    note: string;
  }) => Promise<void>;
}

const COLUMNS: Array<{ status: TaskStatus; badgeBg: string }> = [
  { status: 'TO DO', badgeBg: 'bg-surface-white' },
  { status: 'IN PROGRESS', badgeBg: 'bg-sunny-yellow' },
  { status: 'DONE', badgeBg: 'bg-retro-teal' },
];

const PRIORITY_BG: Record<TaskPriority, string> = {
  1: 'bg-electric-orange',
  2: 'bg-hot-pink',
  3: 'bg-sunny-yellow',
  4: 'bg-cornflower-blue',
  5: 'bg-neutral-tint',
};

const TAG_BG: Record<TagColor, string> = {
  blue: 'bg-cornflower-blue',
  pink: 'bg-hot-pink',
  yellow: 'bg-sunny-yellow',
  teal: 'bg-retro-teal',
  orange: 'bg-electric-orange',
};

const STATUS_PILL_BG: Record<TaskStatus, string> = {
  'TO DO': 'bg-surface-white',
  'IN PROGRESS': 'bg-sunny-yellow',
  DONE: 'bg-retro-teal',
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  'TO DO': 'IN PROGRESS',
  'IN PROGRESS': 'DONE',
  DONE: 'TO DO',
};

export function TaskBoardView({
  project,
  tasks,
  allTags,
  projectMembers,
  selectedTaskDetail,
  filters,
  isLoading = false,
  error = null,
  onRetry,
  onFiltersChange,
  onBackToProjects,
  onSelectTask,
  onUpdateTaskStatus,
  onCreateTask,
  onToggleChecklistItem,
  onAddChecklistItem,
  onAddTagToTask,
  onRemoveTagFromTask,
  onAddWorkLog,
}: TaskBoardViewProps) {
  // Drawer interactive inputs
  const [checklistInput, setChecklistInput] = useState('');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [showSubtaskForm, setShowSubtaskForm] = useState(false);
  const [showTagInput, setShowTagInput] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [workHours, setWorkHours] = useState('2.5');
  const [workDate, setWorkDate] = useState('2026-11-18');
  const [workNote, setWorkNote] = useState('');
  const [workLogError, setWorkLogError] = useState<string | null>(null);

  // New Task Modal
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>(2);
  const [newTaskStatus, setNewTaskStatus] = useState<TaskStatus>('TO DO');
  const [newTaskAssignee, setNewTaskAssignee] = useState(projectMembers[0]?.id ?? '');
  const [newTaskDue, setNewTaskDue] = useState('2026-12-05');
  const [newTaskError, setNewTaskError] = useState<string | null>(null);
  const [isDesktopXl, setIsDesktopXl] = useState(true);

  const resolvedNewTaskAssignee = projectMembers.some((m) => m.id === newTaskAssignee)
    ? newTaskAssignee
    : (projectMembers[0]?.id ?? '');

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const sync = () => setIsDesktopXl(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (newTaskOpen) setNewTaskOpen(false);
        else if (!isDesktopXl && selectedTaskDetail) onSelectTask(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newTaskOpen, isDesktopXl, selectedTaskDetail, onSelectTask]);

  const toggleTagFilter = (tagId: string) => {
    const exists = filters.tagIds.includes(tagId);
    onFiltersChange({
      ...filters,
      tagIds: exists
        ? filters.tagIds.filter((id) => id !== tagId)
        : [...filters.tagIds, tagId],
    });
  };

  const handleChecklistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskDetail || !checklistInput.trim()) return;
    await onAddChecklistItem(selectedTaskDetail.task.id, checklistInput);
    setChecklistInput('');
  };

  const handleSubtaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskDetail || !subtaskInput.trim()) return;
    await onCreateTask({
      projectId: project.id,
      parentTaskId: selectedTaskDetail.task.id,
      assigneeId: selectedTaskDetail.task.assigneeId,
      title: subtaskInput,
      priority: selectedTaskDetail.task.priority,
      status: 'TO DO',
      dueDate: selectedTaskDetail.task.dueDate,
    });
    setSubtaskInput('');
    setShowSubtaskForm(false);
  };

  const handleTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskDetail || !tagInput.trim()) return;
    await onAddTagToTask(selectedTaskDetail.task.id, tagInput);
    setTagInput('');
    setShowTagInput(false);
  };

  const handleWorkLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskDetail) return;
    const err = validateWorkLogForm({
      hours: workHours,
      loggedDate: workDate,
      note: workNote,
    });
    if (err) {
      setWorkLogError(err);
      return;
    }
    setWorkLogError(null);
    try {
      await onAddWorkLog({
        taskId: selectedTaskDetail.task.id,
        hours: Number(workHours),
        loggedDate: workDate,
        note: workNote,
      });
      setWorkNote('');
    } catch (err) {
      setWorkLogError(extractErrorMessage(err));
    }
  };

  const handleCreateNewTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      setNewTaskError('Task title is required.');
      return;
    }
    setNewTaskError(null);
    try {
      await onCreateTask({
        projectId: project.id,
        parentTaskId: null,
        assigneeId: resolvedNewTaskAssignee,
        title: newTaskTitle,
        priority: newTaskPriority,
        status: newTaskStatus,
        dueDate: newTaskDue,
      });
      setNewTaskTitle('');
      setNewTaskOpen(false);
    } catch (err) {
      setNewTaskError(extractErrorMessage(err));
    }
  };

  const statusPillColor =
    project.status === 'COMPLETED'
      ? 'bg-cornflower-blue'
      : project.status === 'ARCHIVED'
        ? 'bg-neutral-tint'
        : 'bg-retro-teal';

  const drawerContent = selectedTaskDetail ? (
    <aside
      aria-label={`Task details for ${selectedTaskDetail.task.title}`}
      className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden flex flex-col"
    >
      {/* Yellow Drawer Header */}
      <header className="bg-sunny-yellow border-b-[3px] border-ink-black px-5 py-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`nb-shadow-xs ${PRIORITY_BG[selectedTaskDetail.task.priority]} border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[11px] font-bold uppercase`}
            >
              P{selectedTaskDetail.task.priority}
            </span>
            <select
              aria-label="Change task status"
              value={selectedTaskDetail.task.status}
              onChange={(e) =>
                onUpdateTaskStatus(
                  selectedTaskDetail.task.id,
                  e.target.value as TaskStatus
                )
              }
              className="nb-shadow-xs bg-surface-white border-2 border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase cursor-pointer focus:outline-none"
            >
              <option value="TO DO">TO DO</option>
              <option value="IN PROGRESS">IN PROGRESS</option>
              <option value="DONE">DONE</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => onSelectTask(null)}
            aria-label="Close task detail drawer"
            className="nb-btn nb-shadow-xs w-8 h-8 bg-surface-white border-[2.5px] border-ink-black rounded inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        <h2 className="font-headline text-[19px] leading-[24px] font-bold uppercase text-on-surface">
          {selectedTaskDetail.task.title}
        </h2>
      </header>

      <div className="p-4 sm:p-5 flex flex-col gap-4">
        {/* BLOCK 1: SUBTASKS HIERARCHY */}
        <section className="bg-surface-white border-[2.5px] border-ink-black rounded p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
              SUBTASKS HIERARCHY ({selectedTaskDetail.subtasks.length})
            </h3>
            <span className="font-label text-[11px] font-bold uppercase text-muted-ink">
              PARENT #{selectedTaskDetail.task.code}
            </span>
          </div>

          {selectedTaskDetail.subtasks.length === 0 ? (
            <p className="font-body text-[13px] text-muted-ink">
              No subtasks linked yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {selectedTaskDetail.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-2 bg-surface-white border-2 border-ink-black rounded px-3 py-2"
                >
                  <span className="flex items-center gap-1.5 font-body text-[13px] text-on-surface min-w-0">
                    <CornerDownRight className="w-3.5 h-3.5 shrink-0 text-muted-ink" aria-hidden="true" />
                    <span className="truncate">{sub.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateTaskStatus(sub.id, NEXT_STATUS[sub.status])}
                    aria-label={`Cycle status for subtask ${sub.title} (currently ${sub.status})`}
                    title="Click to cycle status"
                    className={`nb-btn ${STATUS_PILL_BG[sub.status]} border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[10px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer`}
                  >
                    {sub.status}
                  </button>
                </div>
              ))}
            </div>
          )}

          {showSubtaskForm ? (
            <form onSubmit={handleSubtaskSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={subtaskInput}
                onChange={(e) => setSubtaskInput(e.target.value)}
                placeholder="Subtask title..."
                aria-label="New subtask title"
                className="flex-1 bg-canvas-cream border-2 border-ink-black rounded px-2.5 py-1.5 font-body text-[13px] focus:outline-none"
              />
              <button
                type="submit"
                className="nb-btn nb-shadow-xs bg-sunny-yellow border-2 border-ink-black rounded px-3 py-1.5 font-label text-[11px] font-bold uppercase cursor-pointer"
              >
                ADD
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowSubtaskForm(true)}
              className="self-start text-[11px] font-label font-bold uppercase text-muted-ink hover:text-ink-black underline underline-offset-4 cursor-pointer"
            >
              + ADD SUBTASK
            </button>
          )}
        </section>

        {/* BLOCK 2: CHECKLIST */}
        <section className="bg-surface-white border-[2.5px] border-ink-black rounded p-3.5 flex flex-col gap-3">
          <h3 className="font-label text-[12px] font-bold uppercase tracking-[0.5px] tabular-nums">
            CHECKLIST ({selectedTaskDetail.checklistCompleted}/{selectedTaskDetail.checklistTotal})
          </h3>

          <div className="flex flex-col gap-2">
            {selectedTaskDetail.checklistItems.length === 0 ? (
              <p className="font-body text-[13px] text-muted-ink">
                No checklist items yet. Add one below.
              </p>
            ) : (
              selectedTaskDetail.checklistItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleChecklistItem(selectedTaskDetail.task.id, item.id)}
                  role="checkbox"
                  aria-checked={item.isCompleted}
                  className="flex items-center gap-2.5 text-left group cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-[4px] border-2 border-ink-black inline-flex items-center justify-center shrink-0 transition-colors ${
                      item.isCompleted
                        ? 'bg-retro-teal text-surface-white'
                        : 'bg-surface-white group-hover:bg-sunny-yellow-tint'
                    }`}
                  >
                    {item.isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <span
                    className={`font-body text-[13px] leading-[18px] ${
                      item.isCompleted ? 'line-through text-muted-ink' : 'text-on-surface'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              ))
            )}
          </div>

          <form onSubmit={handleChecklistSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={checklistInput}
              onChange={(e) => setChecklistInput(e.target.value)}
              placeholder="+ Add checklist item..."
              aria-label="Add checklist item"
              className="flex-1 min-w-0 bg-canvas-cream border-2 border-ink-black rounded px-3 py-1.5 font-body text-[13px] placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
            />
            <button
              type="submit"
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-2 border-ink-black rounded px-3.5 py-1.5 font-label text-[11px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              ADD
            </button>
          </form>
        </section>

        {/* BLOCK 3: TAG PILLS */}
        <section aria-label="Task tags" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {selectedTaskDetail.tags.map((tag) => (
              <span
                key={tag.id}
                className={`inline-flex items-center gap-1 ${TAG_BG[tag.color]} border-2 border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase`}
              >
                <span>{tag.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveTagFromTask(selectedTaskDetail.task.id, tag.id)}
                  aria-label={`Remove tag ${tag.name}`}
                  className="hover:bg-ink-black/15 rounded-full p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                </button>
              </span>
            ))}

            <button
              type="button"
              onClick={() => setShowTagInput((v) => !v)}
              className="bg-surface-white hover:bg-sunny-yellow-tint border-2 border-dashed border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase cursor-pointer"
            >
              + ADD TAG
            </button>
          </div>

          {showTagInput && (
            <form onSubmit={handleTagSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="e.g., #PERF or #MOBILE"
                aria-label="New tag name"
                className="flex-1 bg-canvas-cream border-2 border-ink-black rounded px-3 py-1.5 font-body text-[13px] focus:outline-none"
              />
              <button
                type="submit"
                className="nb-btn nb-shadow-xs bg-hot-pink border-2 border-ink-black rounded px-3 py-1.5 font-label text-[11px] font-bold uppercase cursor-pointer"
              >
                SAVE TAG
              </button>
            </form>
          )}
        </section>

        {/* BLOCK 4: WORK LOG */}
        <section className="bg-retro-teal-tint border-[2.5px] border-ink-black rounded p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
              WORK LOG
            </h3>
            <span className="font-label text-[11px] font-bold uppercase tabular-nums">
              TOTAL: {formatHours(selectedTaskDetail.totalLoggedHours).toUpperCase()}
            </span>
          </div>

          <form onSubmit={handleWorkLogSubmit} noValidate className="flex flex-col gap-2.5">
            {workLogError && (
              <p
                role="alert"
                className="flex items-center gap-1.5 bg-error-red/25 border-2 border-ink-black rounded px-2.5 py-1.5 text-[12px] font-semibold"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{workLogError}</span>
              </p>
            )}

            <div className="grid grid-cols-12 gap-2">
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                value={workHours}
                onChange={(e) => setWorkHours(e.target.value)}
                aria-label="Work log hours"
                placeholder="2.5"
                className="col-span-3 bg-surface-white border-2 border-ink-black rounded px-2.5 py-1.5 font-body text-[13px] tabular-nums focus:outline-none"
              />
              <input
                type="date"
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                aria-label="Work log date"
                className="col-span-4 bg-surface-white border-2 border-ink-black rounded px-2 py-1.5 font-body text-[12px] tabular-nums focus:outline-none"
              />
              <input
                type="text"
                value={workNote}
                onChange={(e) => setWorkNote(e.target.value)}
                aria-label="Work log note"
                placeholder="Short note..."
                className="col-span-5 bg-surface-white border-2 border-ink-black rounded px-2.5 py-1.5 font-body text-[13px] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="nb-btn nb-shadow-xs w-full bg-retro-teal border-[2.5px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase tracking-[0.5px] cursor-pointer"
            >
              LOG HOURS
            </button>
          </form>

          <div className="pt-2 border-t-2 border-ink-black flex flex-col gap-1.5">
            {selectedTaskDetail.workLogs.length === 0 ? (
              <p className="font-body text-[12px] text-muted-ink">
                No hours logged yet (flagged in Unlogged Tasks Alert).
              </p>
            ) : (
              selectedTaskDetail.workLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="font-body text-on-surface truncate">
                    <strong className="font-semibold">{log.authorFirstName}</strong> • {log.note}
                  </span>
                  <span className="font-label text-[11px] font-bold uppercase tabular-nums whitespace-nowrap shrink-0">
                    {formatHours(log.hours).toUpperCase()} • {formatShortDate(log.loggedDate).toUpperCase()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </aside>
  ) : null;

  return (
    <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-5">
      {/* Top Project Context Strip */}
      <section
        aria-label="Selected project context"
        className="nb-shadow-sm bg-surface-white border-[3px] border-ink-black rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToProjects}
            className="nb-btn nb-shadow-xs inline-flex items-center gap-1.5 bg-surface-white hover:bg-sunny-yellow-tint border-[2.5px] border-ink-black rounded px-3.5 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>BACK TO PROJECTS</span>
          </button>

          <span className="nb-shadow-xs inline-flex items-center bg-sunny-yellow border-[2.5px] border-ink-black rounded-full px-4 py-1 font-label text-[12px] font-bold uppercase tracking-[0.5px]">
            PROJECT: {project.title}
          </span>
        </div>

        <span
          className={`nb-shadow-xs inline-flex items-center ${statusPillColor} border-[2.5px] border-ink-black rounded-full px-3.5 py-1 font-label text-[11px] font-bold uppercase tracking-[0.5px] whitespace-nowrap`}
        >
          {project.status} POD
        </span>
      </section>

      {/* TASK BOARD Heading + Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-headline text-[26px] sm:text-[32px] leading-[32px] font-bold uppercase tracking-tight">
            TASK BOARD
          </h1>
          <button
            type="button"
            onClick={() => {
              setNewTaskError(null);
              setNewTaskOpen(true);
            }}
            className="nb-btn nb-shadow-xs inline-flex items-center gap-1 bg-electric-orange border-[2.5px] border-ink-black rounded px-3 py-1.5 font-label text-[11px] font-bold uppercase whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
            <span>NEW TASK</span>
          </button>
        </div>

        {/* Filter Controls: Priority 1-5, Status, Tags */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by priority"
            value={filters.priority === 'ALL' ? 'ALL' : String(filters.priority)}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                priority:
                  e.target.value === 'ALL'
                    ? 'ALL'
                    : (Number(e.target.value) as TaskPriority),
              })
            }
            className="nb-shadow-xs bg-surface-white border-[2.5px] border-ink-black rounded px-3 py-1.5 font-label text-[11px] font-bold uppercase cursor-pointer focus:outline-none"
          >
            <option value="ALL">PRIORITY: ALL (P1–P5)</option>
            <option value="1">PRIORITY: P1</option>
            <option value="2">PRIORITY: P2</option>
            <option value="3">PRIORITY: P3</option>
            <option value="4">PRIORITY: P4</option>
            <option value="5">PRIORITY: P5</option>
          </select>

          <select
            aria-label="Filter by column status"
            value={filters.status}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                status: e.target.value as TaskStatus | 'ALL',
              })
            }
            className="nb-shadow-xs bg-surface-white border-[2.5px] border-ink-black rounded px-3 py-1.5 font-label text-[11px] font-bold uppercase cursor-pointer focus:outline-none"
          >
            <option value="ALL">STATUS: ALL COLUMNS</option>
            <option value="TO DO">STATUS: TO DO</option>
            <option value="IN PROGRESS">STATUS: IN PROGRESS</option>
            <option value="DONE">STATUS: DONE</option>
          </select>

          <div className="flex flex-wrap items-center gap-1.5">
            {allTags.slice(0, 4).map((tag) => {
              const active = filters.tagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTagFilter(tag.id)}
                  aria-pressed={active}
                  className={`nb-btn border-[2.5px] border-ink-black rounded-full px-3 py-1 font-label text-[11px] font-bold uppercase whitespace-nowrap cursor-pointer ${
                    active
                      ? `${TAG_BG[tag.color]} nb-shadow-xs ring-2 ring-ink-black ring-offset-1`
                      : `${TAG_BG[tag.color]} opacity-85 hover:opacity-100`
                  }`}
                >
                  {tag.name}
                </button>
              );
            })}
            {(filters.priority !== 'ALL' ||
              filters.status !== 'ALL' ||
              filters.tagIds.length > 0) && (
              <button
                type="button"
                onClick={() =>
                  onFiltersChange({
                    ...filters,
                    priority: 'ALL',
                    status: 'ALL',
                    tagIds: [],
                  })
                }
                className="bg-surface-white border-2 border-ink-black rounded-full px-2.5 py-1 font-label text-[10px] font-bold uppercase cursor-pointer hover:bg-neutral-tint"
              >
                RESET
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Split: 3-Column Kanban Board + Right Task Detail Drawer */}
      {error && (
        <div
          role="alert"
          className="nb-shadow-sm bg-error-red/20 border-[3px] border-ink-black rounded-md px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="font-body text-[13px] font-semibold">{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="nb-btn nb-shadow-xs bg-surface-white border-2 border-ink-black rounded px-3 py-1 font-label text-[11px] font-bold uppercase cursor-pointer"
            >
              RETRY
            </button>
          )}
        </div>
      )}

      {isLoading && tasks.length === 0 ? (
        <div className="nb-shadow-sm bg-surface-white border-[3px] border-ink-black rounded-md p-8 text-center">
          <p className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
            LOADING TASK BOARD...
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          aria-label="Kanban columns"
          className={`grid grid-cols-1 md:grid-cols-3 gap-4 ${
            selectedTaskDetail ? 'xl:col-span-7' : 'xl:col-span-12'
          }`}
        >
          {COLUMNS.map((col) => {
            const columnTasks = tasks.filter((item) => item.task.status === col.status);
            return (
              <div
                key={col.status}
                className="bg-canvas-cream border-[3px] border-ink-black rounded-md p-3.5 flex flex-col gap-3 min-h-[260px]"
              >
                <div className="pb-2.5 border-b-[2.5px] border-ink-black flex items-center justify-between gap-2">
                  <h2 className="font-headline text-[15px] font-bold uppercase tracking-tight">
                    {col.status}
                  </h2>
                  <span
                    className={`${col.badgeBg} border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[11px] font-bold tabular-nums`}
                  >
                    {columnTasks.length}
                  </span>
                </div>

                {columnTasks.length === 0 ? (
                  <p className="font-body text-[13px] text-muted-ink py-6 text-center">
                    No tasks in {col.status}.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {columnTasks.map((card) => {
                      const isSelected = selectedTaskDetail?.task.id === card.task.id;
                      return (
                        <button
                          key={card.task.id}
                          type="button"
                          onClick={() => onSelectTask(card.task.id)}
                          aria-pressed={isSelected}
                          className={`nb-shadow-sm text-left w-full border-[3px] border-ink-black rounded-md p-3.5 flex flex-col gap-2.5 cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-sunny-yellow-tint'
                              : 'bg-surface-white hover:bg-sunny-yellow-tint/50'
                          }`}
                        >
                          {/* Priority + Due Date */}
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span
                              className={`${PRIORITY_BG[card.task.priority]} border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[10px] font-bold uppercase`}
                            >
                              P{card.task.priority}
                            </span>
                            <span className="font-label text-[11px] font-bold uppercase text-muted-ink tabular-nums">
                              {formatShortDate(card.task.dueDate).toUpperCase()}
                            </span>
                          </div>

                          {/* Title */}
                          <p className="font-title text-[14px] leading-[19px] font-semibold text-on-surface">
                            {card.task.title}
                          </p>

                          {/* Tags */}
                          {card.tags.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {card.tags.slice(0, 2).map((tag) => (
                                <span
                                  key={tag.id}
                                  className={`${TAG_BG[tag.color]} border-2 border-ink-black rounded-full px-2 py-0.5 font-label text-[10px] font-bold uppercase`}
                                >
                                  {tag.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Bottom Row: Checklist + Subtasks + Assignee Avatar */}
                          <div className="pt-2 border-t-2 border-ink-black flex items-center justify-between gap-2 w-full">
                            <div className="flex items-center gap-2.5 font-label text-[11px] font-bold tabular-nums text-on-surface">
                              <span className="inline-flex items-center gap-1">
                                <CheckSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {card.checklistCompleted}/{card.checklistTotal}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <CornerDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{card.subtasksCount}</span>
                              </span>
                            </div>
                            {card.assignee && (
                              <AvatarBadge
                                src={card.assignee.avatarUrl}
                                alt={card.assignee.fullName}
                                size="xs"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Desktop Side Drawer (mounted only at xl+) */}
        {selectedTaskDetail && isDesktopXl && (
          <div className="xl:col-span-5 xl:sticky xl:top-24">
            {drawerContent}
          </div>
        )}
      </div>
      )}

      {/* Mobile / Tablet Overlay Drawer (mounted only below xl) */}
      {selectedTaskDetail && !isDesktopXl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Task detail drawer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onSelectTask(null);
          }}
          className="fixed inset-0 z-50 bg-ink-black/45 flex items-end sm:items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto">
            {drawerContent}
          </div>
        </div>
      )}

      {/* + NEW TASK MODAL */}
      {newTaskOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-task-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewTaskOpen(false);
          }}
          className="fixed inset-0 z-50 bg-ink-black/45 flex items-center justify-center p-4"
        >
          <div className="nb-shadow bg-canvas-cream border-[4px] border-ink-black rounded-md max-w-md w-full overflow-hidden">
            <div className="bg-electric-orange border-b-[3px] border-ink-black px-5 py-4 flex items-center justify-between">
              <h2 id="new-task-modal-title" className="font-headline text-[18px] font-bold uppercase">
                ADD TASK TO {project.title}
              </h2>
              <button
                type="button"
                onClick={() => setNewTaskOpen(false)}
                aria-label="Close new task modal"
                className="nb-btn nb-shadow-xs w-8 h-8 bg-surface-white border-[2.5px] border-ink-black rounded inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateNewTask} noValidate className="p-5 flex flex-col gap-3.5">
              {newTaskError && (
                <div
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-3 py-2 text-[13px] font-semibold"
                >
                  {newTaskError}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold uppercase">TASK TITLE</span>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g., Add keyboard shortcut for quick log"
                  className="nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[14px] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold uppercase">PRIORITY</span>
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(Number(e.target.value) as TaskPriority)}
                    className="nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-label text-[12px] font-bold uppercase"
                  >
                    <option value={1}>P1 — Critical</option>
                    <option value={2}>P2 — High</option>
                    <option value={3}>P3 — Normal</option>
                    <option value={4}>P4 — Low</option>
                    <option value={5}>P5 — Backlog</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold uppercase">COLUMN</span>
                  <select
                    value={newTaskStatus}
                    onChange={(e) => setNewTaskStatus(e.target.value as TaskStatus)}
                    className="nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-label text-[12px] font-bold uppercase"
                  >
                    <option value="TO DO">TO DO</option>
                    <option value="IN PROGRESS">IN PROGRESS</option>
                    <option value="DONE">DONE</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold uppercase">ASSIGNEE</span>
                  <select
                    value={resolvedNewTaskAssignee}
                    onChange={(e) => setNewTaskAssignee(e.target.value)}
                    className="nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[13px]"
                  >
                    {projectMembers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold uppercase">DUE DATE</span>
                  <input
                    type="date"
                    value={newTaskDue}
                    onChange={(e) => setNewTaskDue(e.target.value)}
                    className="nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-3 py-2 font-body text-[13px] tabular-nums"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewTaskOpen(false)}
                  className="nb-btn nb-shadow-xs bg-surface-white border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="nb-btn nb-shadow-sm bg-sunny-yellow border-[3px] border-ink-black rounded px-4 py-2 font-label text-[12px] font-bold uppercase cursor-pointer"
                >
                  ADD TASK
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
