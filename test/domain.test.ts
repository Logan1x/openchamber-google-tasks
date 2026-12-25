import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bucketTasks,
  countOpenTasks,
  countTaskNodes,
  dueDateKey,
  dueLabel,
  dueTone,
  localDateKey,
  nestTasks,
  parseTask,
  parseTaskListsPage,
  parseTasksPage,
  type GoogleTask,
  type TaskNode,
} from '../src/domain/tasks.ts';

const task = (overrides: Partial<GoogleTask> & { id: string }): GoogleTask => ({
  title: overrides.id,
  status: 'needsAction',
  ...overrides,
});

test('localDateKey uses local calendar date', () => {
  assert.equal(localDateKey(new Date(2026, 11, 25, 23, 59)), '2026-12-25');
  assert.equal(localDateKey(new Date(2027, 0, 2, 0, 1)), '2027-01-02');
});

test('dueDateKey reads the date part of Google due timestamps', () => {
  assert.equal(dueDateKey('2026-12-25T00:00:00.000Z'), '2026-12-25');
  assert.equal(dueDateKey('2026-12-25'), '2026-12-25');
  assert.equal(dueDateKey(undefined), null);
  assert.equal(dueDateKey('not-a-date'), null);
});

test('bucketTasks sorts open tasks by due date and keeps undated order', () => {
  const tasks: GoogleTask[] = [
    task({ id: 'no-date-1' }),
    task({ id: 'overdue-later', due: '2026-12-22T00:00:00.000Z' }),
    task({ id: 'today-a', due: '2026-12-25T00:00:00.000Z' }),
    task({ id: 'future-later', due: '2027-01-02T00:00:00.000Z' }),
    task({ id: 'done-old', status: 'completed', completed: '2026-12-24T10:00:00.000Z' }),
    task({ id: 'subtask', due: '2026-12-25T00:00:00.000Z', parent: 'today-a' }),
    task({ id: 'overdue-earlier', due: '2026-12-20T00:00:00.000Z' }),
    task({ id: 'future-sooner', due: '2026-12-28T00:00:00.000Z' }),
    task({ id: 'no-date-2' }),
    task({ id: 'done-new', status: 'completed', completed: '2026-12-24T11:00:00.000Z' }),
  ];

  const buckets = bucketTasks(tasks, '2026-12-25');
  assert.deepEqual(buckets.overdue.map((t) => t.id), ['overdue-earlier', 'overdue-later']);
  assert.deepEqual(buckets.today.map((t) => t.id), ['today-a', 'subtask']);
  assert.deepEqual(buckets.upcoming.map((t) => t.id), ['future-sooner', 'future-later']);
  assert.deepEqual(buckets.noDate.map((t) => t.id), ['no-date-1', 'no-date-2']);
  assert.deepEqual(buckets.completed.map((t) => t.id), ['done-new', 'done-old']);
});

test('countOpenTasks ignores completed tasks', () => {
  assert.equal(countOpenTasks([
    task({ id: 'a' }),
    task({ id: 'b', status: 'completed' }),
    task({ id: 'c' }),
  ]), 2);
  assert.equal(countOpenTasks([]), 0);
});

test('dueTone and dueLabel describe dates relative to today', () => {
  const today = '2026-12-25';
  assert.equal(dueTone('2026-12-20T00:00:00.000Z', today), 'overdue');
  assert.equal(dueTone('2026-12-25T00:00:00.000Z', today), 'today');
  assert.equal(dueTone('2026-12-28T00:00:00.000Z', today), 'upcoming');
  assert.equal(dueTone(undefined, today), 'none');

  assert.equal(dueLabel('2026-12-25T00:00:00.000Z', today, 'en-US'), 'Today');
  assert.equal(dueLabel('2026-12-26T00:00:00.000Z', today, 'en-US'), 'Tomorrow');
  assert.equal(dueLabel('2026-12-24T00:00:00.000Z', today, 'en-US'), 'Yesterday');
  assert.equal(dueLabel('2026-12-20T00:00:00.000Z', today, 'en-US'), 'Dec 20');
  assert.equal(dueLabel('2026-12-28T00:00:00.000Z', today, 'en-US'), 'Dec 28');
  assert.equal(dueLabel('2027-01-02T00:00:00.000Z', today, 'en-US'), 'Jan 2, 2027');
  assert.equal(dueLabel(undefined, today, 'en-US'), '');
});

test('nestTasks nests subtasks under their parent in the same section', () => {
  const shape = (nodes: readonly TaskNode[]): unknown => nodes.map((node) => ({
    id: node.task.id,
    detached: node.detachedSubtask,
    children: shape(node.children),
  }));

  const tasks: GoogleTask[] = [
    task({ id: 'parent', due: '2026-12-25T00:00:00.000Z' }),
    task({ id: 'other', due: '2026-12-25T00:00:00.000Z' }),
    task({ id: 'child-b', parent: 'parent', due: '2026-12-25T00:00:00.000Z' }),
    task({ id: 'child-a', parent: 'parent', due: '2026-12-25T00:00:00.000Z' }),
  ];
  assert.deepEqual(shape(nestTasks(tasks)), [
    { id: 'parent', detached: false, children: [
      { id: 'child-b', detached: false, children: [] },
      { id: 'child-a', detached: false, children: [] },
    ] },
    { id: 'other', detached: false, children: [] },
  ]);
  assert.equal(countTaskNodes(nestTasks(tasks)), 4);
});

test('nestTasks attaches a subtask even when it appears before its parent', () => {
  const nodes = nestTasks([
    task({ id: 'child', parent: 'parent' }),
    task({ id: 'parent' }),
  ]);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0]?.task.id, 'parent');
  assert.deepEqual(nodes[0]?.children.map((node) => node.task.id), ['child']);
  assert.equal(nodes[0]?.children[0]?.detachedSubtask, false);
});

test('nestTasks marks subtasks whose parent is absent or invalid', () => {
  const nodes = nestTasks([
    task({ id: 'orphan', parent: 'missing' }),
    task({ id: 'self', parent: 'self' }),
    task({ id: 'plain' }),
  ]);
  assert.deepEqual(nodes.map((node) => [node.task.id, node.detachedSubtask]), [
    ['orphan', true],
    ['self', true],
    ['plain', false],
  ]);
  assert.equal(countTaskNodes(nodes), 3);
});

test('nestTasks breaks parent cycles instead of looping', () => {
  const nodes = nestTasks([
    task({ id: 'a', parent: 'b' }),
    task({ id: 'b', parent: 'a' }),
  ]);
  assert.equal(nodes.length, 2);
  assert.deepEqual(nodes.map((node) => node.task.id), ['a', 'b']);
  assert.ok(nodes.every((node) => node.detachedSubtask && node.children.length === 0));
  assert.equal(countTaskNodes(nodes), 2);
});

test('nestTasks supports deeper chains and counts every nested item', () => {
  const nodes = nestTasks([
    task({ id: 'grandchild', parent: 'child' }),
    task({ id: 'child', parent: 'parent' }),
    task({ id: 'parent' }),
  ]);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0]?.task.id, 'parent');
  assert.equal(nodes[0]?.children[0]?.task.id, 'child');
  assert.equal(nodes[0]?.children[0]?.children[0]?.task.id, 'grandchild');
  assert.equal(countTaskNodes(nodes), 3);
});

test('parseTask validates required fields and keeps optional fields', () => {
  assert.equal(parseTask(null), null);
  assert.equal(parseTask({ title: 'No id' }), null);
  assert.deepEqual(parseTask({
    id: 't1',
    title: 'Pay bill',
    notes: 'Use the blue card',
    status: 'completed',
    due: '2026-12-25T00:00:00.000Z',
    completed: '2026-12-24T09:00:00.000Z',
    hidden: true,
    parent: 'p1',
    extra: 'ignored',
  }), {
    id: 't1',
    title: 'Pay bill',
    notes: 'Use the blue card',
    status: 'completed',
    due: '2026-12-25T00:00:00.000Z',
    completed: '2026-12-24T09:00:00.000Z',
    hidden: true,
    parent: 'p1',
  });
  assert.deepEqual(parseTask({ id: 't2' }), { id: 't2', title: '', status: 'needsAction' });
});

test('parseTasksPage and parseTaskListsPage tolerate bad entries', () => {
  assert.deepEqual(parseTasksPage({ items: [{ id: 'a', title: 'A' }, { title: 'bad' }, null], nextPageToken: 'next' }), {
    tasks: [{ id: 'a', title: 'A', status: 'needsAction' }],
    nextPageToken: 'next',
  });
  assert.deepEqual(parseTasksPage({}), { tasks: [], nextPageToken: null });
  assert.deepEqual(parseTaskListsPage({ items: [{ id: 'l1', title: 'My Tasks', updated: '2026-12-01T00:00:00.000Z' }, { id: 'l2' }, { title: 'bad' }] }), {
    lists: [
      { id: 'l1', title: 'My Tasks', updated: '2026-12-01T00:00:00.000Z' },
      { id: 'l2', title: 'l2' },
    ],
    nextPageToken: null,
  });
});
