'use client';

import React, { useState } from 'react';
import { CornerDownRight, Database } from 'lucide-react';
import { formatHours, SQL_VIEWS } from '@/lib/domain';
import type {
  ContributorWorkloadRow,
  ProjectProgressRow,
  TaskHierarchyRow,
  TaskStatus,
  UnloggedTaskRow,
} from '@/lib/types';

interface SqlAnalyticsViewProps {
  projectProgress: ProjectProgressRow[];
  taskHierarchy: TaskHierarchyRow[];
  contributorsWorkload: ContributorWorkloadRow[];
  unloggedTasks: UnloggedTaskRow[];
  onInspectUnloggedTask: (projectId: string, taskId: string) => void;
}

const STATUS_PILL_BG: Record<TaskStatus, string> = {
  'TO DO': 'bg-surface-white',
  'IN PROGRESS': 'bg-sunny-yellow',
  DONE: 'bg-retro-teal',
};

export function SqlAnalyticsView({
  projectProgress,
  taskHierarchy,
  contributorsWorkload,
  unloggedTasks,
  onInspectUnloggedTask,
}: SqlAnalyticsViewProps) {
  const [openSql, setOpenSql] = useState<Record<string, boolean>>({
    progress: true,
    hierarchy: false,
    contributors: false,
    unlogged: false,
  });

  const toggleSql = (key: string) => {
    setOpenSql((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 sm:gap-8">
      {/* Header Row */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-headline text-[28px] sm:text-[36px] leading-[32px] sm:leading-[40px] font-bold uppercase tracking-tight">
            ANALYTICS &amp; SQL LAB
          </h1>
          <p className="font-body text-[15px] leading-[22px] text-muted-ink max-w-2xl">
            Live PostgreSQL views powering PeaPod metrics. Inspect any report card to view the underlying SQL query and join structure.
          </p>
        </div>

        <span className="nb-shadow-xs inline-flex items-center gap-2 bg-retro-teal border-[3px] border-ink-black rounded-full px-4 py-1.5 font-label text-[12px] font-bold uppercase tracking-[0.5px] whitespace-nowrap shrink-0">
          <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>4 LIVE VIEWS CONNECTED</span>
        </span>
      </section>

      {/* 2x2 Report Cards Grid */}
      <section aria-label="SQL analytics report cards" className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card A: Project Progress Summary */}
        <article className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden flex flex-col">
          <header className="bg-retro-teal border-b-[3px] border-ink-black px-5 py-4 flex items-center justify-between gap-3">
            <h2 className="font-headline text-[18px] sm:text-[20px] font-bold uppercase">
              PROJECT PROGRESS SUMMARY
            </h2>
            <button
              type="button"
              onClick={() => toggleSql('progress')}
              aria-expanded={openSql.progress}
              aria-controls="sql-panel-progress"
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-[3px] border-ink-black rounded px-3.5 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              {openSql.progress ? 'HIDE SQL' : 'VIEW SQL'}
            </button>
          </header>

          <div className="p-5 flex flex-col gap-4">
            <div className="border-[3px] border-ink-black rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-canvas-cream border-b-[3px] border-ink-black">
                  <tr className="h-11">
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      PROJECT POD
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase text-right">
                      PROGRESS %
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase text-right">
                      TOTAL HOURS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-ink-black">
                  {projectProgress.slice(0, 5).map((row) => (
                    <tr key={row.projectId} className="h-11 hover:bg-canvas-cream/50">
                      <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                        {row.projectName}
                      </td>
                      <td className="px-4 py-2 font-label text-[13px] font-bold tabular-nums text-right">
                        {row.progressPct}%
                      </td>
                      <td className="px-4 py-2 font-label text-[13px] font-bold tabular-nums text-right">
                        {formatHours(row.totalHours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {openSql.progress && (
              <div
                id="sql-panel-progress"
                className="bg-sunny-yellow-tint border-[3px] border-ink-black rounded p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase">
                    VIEW: {SQL_VIEWS.projectProgress.viewName}
                  </span>
                  <span className="font-mono text-[11px] text-muted-ink tabular-nums">
                    {SQL_VIEWS.projectProgress.latencyLabel}
                  </span>
                </div>
                <pre className="font-mono text-[12px] leading-[18px] text-on-surface overflow-x-auto whitespace-pre">
                  {SQL_VIEWS.projectProgress.query}
                </pre>
              </div>
            )}
          </div>
        </article>

        {/* Card B: Task Hierarchy Tree */}
        <article className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden flex flex-col">
          <header className="bg-cornflower-blue border-b-[3px] border-ink-black px-5 py-4 flex items-center justify-between gap-3">
            <h2 className="font-headline text-[18px] sm:text-[20px] font-bold uppercase">
              TASK HIERARCHY TREE
            </h2>
            <button
              type="button"
              onClick={() => toggleSql('hierarchy')}
              aria-expanded={openSql.hierarchy}
              aria-controls="sql-panel-hierarchy"
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-[3px] border-ink-black rounded px-3.5 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              {openSql.hierarchy ? 'HIDE SQL' : 'VIEW SQL'}
            </button>
          </header>

          <div className="p-5 flex flex-col gap-4">
            <div className="border-[3px] border-ink-black rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-canvas-cream border-b-[3px] border-ink-black">
                  <tr className="h-11">
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      PARENT TASK
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      CHILD SUBTASK
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase text-right">
                      STATUS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-ink-black">
                  {taskHierarchy.slice(0, 5).map((row) => (
                    <tr key={row.subtaskId} className="h-11 hover:bg-canvas-cream/50">
                      <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                        {row.parentTask}
                      </td>
                      <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                        <span className="inline-flex items-center gap-1.5">
                          <CornerDownRight className="w-3.5 h-3.5 text-muted-ink shrink-0" aria-hidden="true" />
                          <span>{row.subtask}</span>
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        <span
                          className={`${STATUS_PILL_BG[row.status]} border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[11px] font-bold uppercase whitespace-nowrap`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {openSql.hierarchy && (
              <div
                id="sql-panel-hierarchy"
                className="bg-sunny-yellow-tint border-[3px] border-ink-black rounded p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase">
                    VIEW: {SQL_VIEWS.taskHierarchy.viewName}
                  </span>
                  <span className="font-mono text-[11px] text-muted-ink tabular-nums">
                    {SQL_VIEWS.taskHierarchy.latencyLabel}
                  </span>
                </div>
                <pre className="font-mono text-[12px] leading-[18px] text-on-surface overflow-x-auto whitespace-pre">
                  {SQL_VIEWS.taskHierarchy.query}
                </pre>
              </div>
            )}
          </div>
        </article>

        {/* Card C: Top Contributors Workload (Strictly NO hourly rates) */}
        <article className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden flex flex-col">
          <header className="bg-hot-pink border-b-[3px] border-ink-black px-5 py-4 flex items-center justify-between gap-3">
            <h2 className="font-headline text-[18px] sm:text-[20px] font-bold uppercase">
              TOP CONTRIBUTORS WORKLOAD
            </h2>
            <button
              type="button"
              onClick={() => toggleSql('contributors')}
              aria-expanded={openSql.contributors}
              aria-controls="sql-panel-contributors"
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-[3px] border-ink-black rounded px-3.5 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              {openSql.contributors ? 'HIDE SQL' : 'VIEW SQL'}
            </button>
          </header>

          <div className="p-5 flex flex-col gap-4">
            <div className="border-[3px] border-ink-black rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-canvas-cream border-b-[3px] border-ink-black">
                  <tr className="h-11">
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      MEMBER
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      ROLE
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase text-right">
                      LOGGED HOURS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-ink-black">
                  {contributorsWorkload.slice(0, 5).map((row) => (
                    <tr key={row.userId} className="h-11 hover:bg-canvas-cream/50">
                      <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                        {row.memberName}
                      </td>
                      <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                        {row.role}
                      </td>
                      <td className="px-4 py-2 font-label text-[13px] font-bold tabular-nums text-right">
                        {formatHours(row.loggedHours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {openSql.contributors && (
              <div
                id="sql-panel-contributors"
                className="bg-sunny-yellow-tint border-[3px] border-ink-black rounded p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase">
                    VIEW: {SQL_VIEWS.contributorsWorkload.viewName}
                  </span>
                  <span className="font-mono text-[11px] text-muted-ink tabular-nums">
                    {SQL_VIEWS.contributorsWorkload.latencyLabel}
                  </span>
                </div>
                <pre className="font-mono text-[12px] leading-[18px] text-on-surface overflow-x-auto whitespace-pre">
                  {SQL_VIEWS.contributorsWorkload.query}
                </pre>
              </div>
            )}
          </div>
        </article>

        {/* Card D: Unlogged Tasks Alert */}
        <article className="nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden flex flex-col">
          <header className="bg-electric-orange border-b-[3px] border-ink-black px-5 py-4 flex items-center justify-between gap-3">
            <h2 className="font-headline text-[18px] sm:text-[20px] font-bold uppercase">
              UNLOGGED TASKS ALERT
            </h2>
            <button
              type="button"
              onClick={() => toggleSql('unlogged')}
              aria-expanded={openSql.unlogged}
              aria-controls="sql-panel-unlogged"
              className="nb-btn nb-shadow-xs bg-sunny-yellow border-[3px] border-ink-black rounded px-3.5 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              {openSql.unlogged ? 'HIDE SQL' : 'VIEW SQL'}
            </button>
          </header>

          <div className="p-5 flex flex-col gap-4">
            <div className="border-[3px] border-ink-black rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-canvas-cream border-b-[3px] border-ink-black">
                  <tr className="h-11">
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      TASK TITLE
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase">
                      ASSIGNEE
                    </th>
                    <th scope="col" className="px-4 py-2 font-label text-[11px] font-bold uppercase text-right">
                      LOGGED
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-ink-black">
                  {unloggedTasks.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center font-body text-[14px] text-muted-ink">
                        All active tasks have logged work hours. Nice job, crew!
                      </td>
                    </tr>
                  ) : (
                    unloggedTasks.map((row) => (
                      <tr
                        key={row.taskId}
                        className="h-11 hover:bg-sunny-yellow-tint/50"
                      >
                        <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                          <button
                            type="button"
                            onClick={() => onInspectUnloggedTask(row.projectId, row.taskId)}
                            className="text-left hover:underline underline-offset-2 cursor-pointer"
                          >
                            {row.taskTitle}
                          </button>
                        </td>
                        <td className="px-4 py-2 font-body text-[14px] text-on-surface">
                          {row.assigneeName}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <span className="bg-error-red border-2 border-ink-black rounded-full px-2.5 py-0.5 font-label text-[11px] font-bold uppercase tabular-nums whitespace-nowrap">
                            0.0H
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {openSql.unlogged && (
              <div
                id="sql-panel-unlogged"
                className="bg-sunny-yellow-tint border-[3px] border-ink-black rounded p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase">
                    VIEW: {SQL_VIEWS.unloggedTasks.viewName}
                  </span>
                  <span className="font-mono text-[11px] text-muted-ink tabular-nums">
                    {SQL_VIEWS.unloggedTasks.latencyLabel}
                  </span>
                </div>
                <pre className="font-mono text-[12px] leading-[18px] text-on-surface overflow-x-auto whitespace-pre">
                  {SQL_VIEWS.unloggedTasks.query}
                </pre>
              </div>
            )}
          </div>
        </article>
      </section>
    </main>
  );
}
