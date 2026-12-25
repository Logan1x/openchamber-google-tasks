export type TaskStatus = 'needsAction' | 'completed';

export type GoogleTaskList = {
  id: string;
  title: string;
  updated?: string;
};

export type GoogleTask = {
  id: string;
  title: string;
  notes?: string;
  status: TaskStatus;
  due?: string;
  completed?: string;
  parent?: string;
  position?: string;
  hidden?: boolean;
};

export type TaskBuckets = {
  overdue: GoogleTask[];
  today: GoogleTask[];
  upcoming: GoogleTask[];
  noDate: GoogleTask[];
  completed: GoogleTask[];
};

export type TaskNode = {
  task: GoogleTask;
  children: TaskNode[];
  /** A subtask whose parent is not in the same section (or whose parent link is invalid). */
  detachedSubtask: boolean;
};

export type DueTone = 'overdue' | 'today' | 'upcoming' | 'none';

export type TasksPage = {
  tasks: GoogleTask[];
  nextPageToken: string | null;
};

export type TaskListsPage = {
  lists: GoogleTaskList[];
  nextPageToken: string | null;
};

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})/;

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
);

const asNonEmptyString = (value: unknown): string | null => (
  typeof value === 'string' && value.trim().length > 0 ? value : null
);

const readString = (value: unknown): string | undefined => (
  typeof value === 'string' ? value : undefined
);

const readNextPageToken = (payload: Record<string, unknown>): string | null => {
  const token = asNonEmptyString(payload.nextPageToken);
  return token;
};

/** Local calendar day as YYYY-MM-DD. */
export const localDateKey = (date: Date): string => {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Google Tasks stores a due date as midnight UTC (for example 2026-12-25T00:00:00.000Z).
 * The date part is what the user picked, so compare and display that directly
 * instead of converting the timestamp and letting a timezone shift the day.
 */
export const dueDateKey = (due: string | undefined): string | null => {
  if (!due) return null;
  const match = DATE_KEY.exec(due);
  return match ? due.slice(0, 10) : null;
};

const dayNumber = (key: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = Date.UTC(year, month - 1, day);
  return Number.isNaN(value) ? null : Math.round(value / 86_400_000);
};

/** Whole days from todayKey to key (positive means the due date is in the future). */
export const daysFromToday = (key: string, todayKey: string): number | null => {
  const due = dayNumber(key);
  const today = dayNumber(todayKey);
  if (due === null || today === null) return null;
  return due - today;
};

export const bucketTasks = (tasks: readonly GoogleTask[], todayKey: string): TaskBuckets => {
  type Dated = { task: GoogleTask; index: number; key: string };
  const overdue: Dated[] = [];
  const today: Dated[] = [];
  const upcoming: Dated[] = [];
  const noDate: GoogleTask[] = [];
  const completed: { task: GoogleTask; index: number }[] = [];

  tasks.forEach((task, index) => {
    if (task.status === 'completed') {
      completed.push({ task, index });
      return;
    }
    const key = dueDateKey(task.due);
    if (!key) {
      noDate.push(task);
    } else if (key < todayKey) {
      overdue.push({ task, index, key });
    } else if (key === todayKey) {
      today.push({ task, index, key });
    } else {
      upcoming.push({ task, index, key });
    }
  });

  const byDateThenOrder = (a: Dated, b: Dated): number => {
    if (a.key !== b.key) return a.key < b.key ? -1 : 1;
    return a.index - b.index;
  };
  overdue.sort(byDateThenOrder);
  today.sort(byDateThenOrder);
  upcoming.sort(byDateThenOrder);

  const completionTime = (task: GoogleTask): number => {
    const parsed = task.completed ? Date.parse(task.completed) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  };
  completed.sort((a, b) => {
    const difference = completionTime(b.task) - completionTime(a.task);
    return difference !== 0 ? difference : a.index - b.index;
  });

  return {
    overdue: overdue.map((entry) => entry.task),
    today: today.map((entry) => entry.task),
    upcoming: upcoming.map((entry) => entry.task),
    noDate,
    completed: completed.map((entry) => entry.task),
  };
};

export const countOpenTasks = (tasks: readonly GoogleTask[]): number => (
  tasks.filter((task) => task.status !== 'completed').length
);

/**
 * Turns one already-sorted section into a tree. A subtask is nested under its
 * parent only when the parent is in the same section; otherwise it stays a
 * top-level row marked as a detached subtask. Invalid/cyclic parent links are
 * broken so rendering can never loop.
 */
export const nestTasks = (tasks: readonly GoogleTask[]): TaskNode[] => {
  const nodes = new Map<string, TaskNode>();
  for (const task of tasks) {
    nodes.set(task.id, { task, children: [], detachedSubtask: false });
  }

  const wouldCycle = (taskId: string, parentId: string): boolean => {
    let cursor: string | undefined = parentId;
    const seen = new Set<string>();
    while (cursor !== undefined && !seen.has(cursor)) {
      if (cursor === taskId) return true;
      seen.add(cursor);
      cursor = nodes.get(cursor)?.task.parent;
    }
    return false;
  };

  const roots: TaskNode[] = [];
  for (const task of tasks) {
    const node = nodes.get(task.id);
    if (!node) continue;
    const parentId = task.parent;
    if (!parentId) {
      roots.push(node);
      continue;
    }
    const parentNode = nodes.get(parentId);
    if (!parentNode || parentId === task.id || wouldCycle(task.id, parentId)) {
      node.detachedSubtask = true;
      roots.push(node);
      continue;
    }
    parentNode.children.push(node);
  }
  return roots;
};

export const countTaskNodes = (nodes: readonly TaskNode[]): number => (
  nodes.reduce((total, node) => total + 1 + countTaskNodes(node.children), 0)
);

export const dueTone = (due: string | undefined, todayKey: string): DueTone => {
  const key = dueDateKey(due);
  if (!key) return 'none';
  if (key < todayKey) return 'overdue';
  if (key === todayKey) return 'today';
  return 'upcoming';
};

export const dueLabel = (due: string | undefined, todayKey: string, locale?: string): string => {
  const key = dueDateKey(due);
  if (!key) return '';
  const diff = daysFromToday(key, todayKey);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';

  const [yearText = '', monthText = '', dayText = ''] = key.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return key;

  const date = new Date(Date.UTC(year, month - 1, day));
  const sameYear = yearText === todayKey.slice(0, 4);
  try {
    return date.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
      timeZone: 'UTC',
    });
  } catch {
    return key;
  }
};

export const parseTask = (payload: unknown): GoogleTask | null => {
  const record = asRecord(payload);
  if (!record) return null;
  const id = asNonEmptyString(record.id);
  if (!id) return null;

  const task: GoogleTask = {
    id,
    title: readString(record.title) ?? '',
    status: record.status === 'completed' ? 'completed' : 'needsAction',
  };
  const notes = readString(record.notes);
  const due = readString(record.due);
  const completed = readString(record.completed);
  const parent = asNonEmptyString(record.parent);
  const position = readString(record.position);
  const hidden = record.hidden;
  if (notes !== undefined) task.notes = notes;
  if (due !== undefined) task.due = due;
  if (completed !== undefined) task.completed = completed;
  if (parent) task.parent = parent;
  if (position !== undefined) task.position = position;
  if (typeof hidden === 'boolean') task.hidden = hidden;
  return task;
};

export const parseTaskListsPage = (payload: unknown): TaskListsPage => {
  const record = asRecord(payload);
  if (!record) return { lists: [], nextPageToken: null };
  const lists: GoogleTaskList[] = [];
  for (const entry of Array.isArray(record.items) ? record.items : []) {
    const item = asRecord(entry);
    if (!item) continue;
    const id = asNonEmptyString(item.id);
    if (!id) continue;
    const list: GoogleTaskList = {
      id,
      title: asNonEmptyString(item.title) ?? asNonEmptyString(item.id) ?? 'Untitled list',
    };
    const updated = readString(item.updated);
    if (updated !== undefined) list.updated = updated;
    lists.push(list);
  }
  return { lists, nextPageToken: readNextPageToken(record) };
};

export const parseTasksPage = (payload: unknown): TasksPage => {
  const record = asRecord(payload);
  if (!record) return { tasks: [], nextPageToken: null };
  const tasks: GoogleTask[] = [];
  for (const entry of Array.isArray(record.items) ? record.items : []) {
    const task = parseTask(entry);
    if (task) tasks.push(task);
  }
  return { tasks, nextPageToken: readNextPageToken(record) };
};
