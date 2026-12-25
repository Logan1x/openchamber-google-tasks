import type { HostClient } from '@openchamber/sdk';
import {
  parseTask,
  parseTaskListsPage,
  parseTasksPage,
  type GoogleTask,
  type GoogleTaskList,
} from './domain/tasks.ts';

type Requester = Pick<HostClient, 'request'>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const LISTS_PAGE_LIMIT = 10;
const TASKS_PAGE_LIMIT = 20;

export class GoogleTasksApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleTasksApiError';
    this.status = status;
  }
}

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
);

const errorMessage = (payload: unknown, status: number): string => {
  const record = asRecord(payload);
  if (record) {
    const nested = asRecord(record.error);
    if (nested) {
      const message = nested.message;
      if (typeof message === 'string' && message.trim()) return message.trim();
    }
    if (typeof record.error_description === 'string' && record.error_description.trim()) {
      return record.error_description.trim();
    }
    if (typeof record.error === 'string' && record.error.trim()) return record.error.trim();
  }
  if (status === 403) {
    return 'Google refused the request (403). Check that the Google Tasks API is enabled for your OAuth client and that the account has access.';
  }
  return `Google Tasks API returned ${status}.`;
};

const call = async (
  host: Requester,
  method: Method,
  path: string,
  query?: Record<string, string>,
  body?: string,
): Promise<unknown> => {
  const response = await host.request({
    method,
    path,
    ...(query ? { query } : {}),
    ...(body !== undefined ? { body } : {}),
  });

  let payload: unknown = null;
  if (response.body.trim()) {
    try {
      payload = JSON.parse(response.body);
    } catch {
      payload = null;
    }
  }

  if (response.status < 200 || response.status >= 300) {
    throw new GoogleTasksApiError(errorMessage(payload, response.status), response.status);
  }
  return payload;
};

const listTasksPath = (listId: string): string => (
  `/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`
);

const taskPath = (listId: string, taskId: string): string => (
  `${listTasksPath(listId)}/${encodeURIComponent(taskId)}`
);

export const fetchTaskLists = async (host: Requester): Promise<GoogleTaskList[]> => {
  const lists: GoogleTaskList[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < LISTS_PAGE_LIMIT; page += 1) {
    const query: Record<string, string> = { maxResults: '100' };
    if (pageToken) query.pageToken = pageToken;
    const payload = await call(host, 'GET', '/tasks/v1/users/@me/lists', query);
    const parsed = parseTaskListsPage(payload);
    lists.push(...parsed.lists);
    pageToken = parsed.nextPageToken;
    if (!pageToken) break;
  }
  return lists;
};

export const fetchTasks = async (host: Requester, listId: string): Promise<GoogleTask[]> => {
  const tasks: GoogleTask[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < TASKS_PAGE_LIMIT; page += 1) {
    const query: Record<string, string> = {
      showCompleted: 'true',
      showHidden: 'true',
      maxResults: '100',
    };
    if (pageToken) query.pageToken = pageToken;
    const payload = await call(host, 'GET', listTasksPath(listId), query);
    const parsed = parseTasksPage(payload);
    tasks.push(...parsed.tasks);
    pageToken = parsed.nextPageToken;
    if (!pageToken) break;
  }
  return tasks;
};

/** Returns the created task, or null when the response could not be read and a refresh is needed. */
export const createTask = async (
  host: Requester,
  listId: string,
  title: string,
): Promise<GoogleTask | null> => {
  const payload = await call(
    host,
    'POST',
    listTasksPath(listId),
    undefined,
    JSON.stringify({ title }),
  );
  return parseTask(payload);
};

export const updateTaskStatus = async (
  host: Requester,
  listId: string,
  taskId: string,
  status: 'completed' | 'needsAction',
): Promise<GoogleTask | null> => {
  const payload = await call(
    host,
    'PATCH',
    taskPath(listId, taskId),
    undefined,
    JSON.stringify({ status }),
  );
  return parseTask(payload);
};
