import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  filterProjectTasks,
  formatDateRange,
  getHubMetrics,
  getProjectSummary,
  getTaskDetail,
  queryProjectProgressSummary,
  queryTaskHierarchyTree,
  queryTopContributorsWorkload,
  queryUnloggedTasksAlert,
  validateLoginForm,
  validateProjectForm,
  validateSignUpForm,
  validateWorkLogForm,
} from './domain';

test('seed database hub metrics match PeaPod baseline totals', () => {
  const db = createSeedDatabase();
  const metrics = getHubMetrics(db);
  assert.equal(metrics.activeProjectsCount, 5);
  assert.equal(metrics.totalLoggedHours, 412.5);
  assert.ok(metrics.openTasksCount > 0);
});

test('project summary computes hours, completion %, and role breakdown', () => {
  const db = createSeedDatabase();
  const sprout = db.projects.find((p) => p.id === 'prj-sprout')!;
  const summary = getProjectSummary(db, sprout);

  assert.equal(summary.totalHours, 128.5);
  assert.equal(summary.roleSummaryLabel, '1 MGR • 2 DEV');
  assert.equal(summary.members.length, 3);
  assert.equal(formatDateRange(sprout.startDate, sprout.endDate), 'Oct 12 – Nov 30');
});

test('filterProjectTasks filters by priority, status, tag, and search query', () => {
  const db = createSeedDatabase();

  const p1Tasks = filterProjectTasks(db, 'prj-sprout', {
    priority: 1,
    status: 'ALL',
    tagIds: [],
    searchQuery: '',
  });
  assert.ok(p1Tasks.length >= 2);
  assert.ok(p1Tasks.every((t) => t.task.priority === 1));

  const sqlTagTasks = filterProjectTasks(db, 'prj-sprout', {
    priority: 'ALL',
    status: 'ALL',
    tagIds: ['tag-sql'],
    searchQuery: '',
  });
  assert.ok(sqlTagTasks.some((t) => t.task.id === 'tsk-42'));

  const searched = filterProjectTasks(db, 'prj-sprout', {
    priority: 'ALL',
    status: 'ALL',
    tagIds: [],
    searchQuery: 'oauth',
  });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].task.id, 'tsk-41');
});

test('SQL analytics evaluators reflect live work logs and unlogged tasks', () => {
  const db = createSeedDatabase();

  const progress = queryProjectProgressSummary(db);
  assert.equal(progress[0].projectName, 'Sprout Mobile v2');
  assert.equal(progress[0].totalHours, 128.5);

  const hierarchy = queryTaskHierarchyTree(db);
  assert.ok(hierarchy.some((r) => r.subtask.includes('LEFT JOIN')));

  const contributors = queryTopContributorsWorkload(db);
  assert.ok(contributors.length >= 3);
  assert.ok(contributors[0].loggedHours >= contributors[1].loggedHours);

  const unloggedBefore = queryUnloggedTasksAlert(db);
  assert.equal(unloggedBefore.length, 3);
  assert.ok(unloggedBefore.some((r) => r.taskId === 'tsk-43'));

  // Adding a work log removes task from Unlogged Tasks Alert
  const updatedDb = {
    ...db,
    workLogs: [
      ...db.workLogs,
      {
        id: 'wl-test',
        taskId: 'tsk-43',
        userId: 'usr-chloe',
        hours: 2.0,
        loggedDate: '2026-12-01',
        note: 'Initial sticker sketches',
      },
    ],
  };
  const unloggedAfter = queryUnloggedTasksAlert(updatedDb);
  assert.equal(unloggedAfter.length, 2);
  assert.ok(!unloggedAfter.some((r) => r.taskId === 'tsk-43'));
});

test('getTaskDetail returns subtasks, checklist counts, tags, and work logs', () => {
  const db = createSeedDatabase();
  const detail = getTaskDetail(db, 'tsk-42');
  assert.ok(detail);
  assert.equal(detail.subtasks.length, 3);
  assert.equal(detail.checklistCompleted, 3);
  assert.equal(detail.checklistTotal, 5);
  assert.equal(detail.tags.length, 3);
  assert.equal(detail.workLogs.length, 2);
  assert.equal(detail.totalLoggedHours, 4.5);
});

test('form validators reject invalid inputs and accept valid inputs', () => {
  assert.ok(validateLoginForm('', '1234'));
  assert.ok(validateLoginForm('bad-email', '1234'));
  assert.equal(validateLoginForm('mina@peapod.app', 'secret'), null);

  assert.ok(
    validateSignUpForm({
      fullName: 'Mina',
      jobTitle: 'Manager',
      email: 'mina@peapod.app',
      password: 'password1',
      confirmPassword: 'password2',
    })
  );
  assert.equal(
    validateSignUpForm({
      fullName: 'Mina',
      jobTitle: 'Manager',
      email: 'mina@peapod.app',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    null
  );

  assert.ok(
    validateProjectForm({
      title: 'Launch',
      startDate: '2026-12-10',
      endDate: '2026-12-01',
    })
  );
  assert.equal(
    validateProjectForm({
      title: 'Launch',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
    }),
    null
  );

  assert.ok(validateWorkLogForm({ hours: '0', loggedDate: '2026-12-01', note: 'hi' }));
  assert.equal(
    validateWorkLogForm({ hours: '2.5', loggedDate: '2026-12-01', note: 'Built SQL view' }),
    null
  );
});
