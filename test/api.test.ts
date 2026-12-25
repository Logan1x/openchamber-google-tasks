import test from 'node:test';
import assert from 'node:assert/strict';
import type { HostClient, GuestRequest } from '@openchamber/sdk';
import {
  createTask,
  fetchTaskLists,
  fetchTasks,
  GoogleTasksApiError,
  updateTaskStatus,
} from '../src/api.ts';

type FakeAnswer = { status: number; body: unknown };
type Requester = Pick<HostClient, 'request'>;

const fakeHost = (answers: FakeAnswer[]): { host: Requester; calls: GuestRequest[] } => {
  const calls: GuestRequest[] = [];
  const queue = [...answers];
  const request: Requester['request'] = async (request) => {
    calls.push(request);
    const answer = queue.shift();
    if (!answer) throw new Error('Fake host ran out of answers.');
    return {
      status: answer.status,
      body: typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body),
    };
  };
  return { host: { request }, calls };
};

test('fetchTaskLists follows nextPageToken and sends maxResults', async () => {
  const { host, calls } = fakeHost([
    { status: 200, body: { items: [{ id: 'a', title: 'A' }], nextPageToken: 'tok' } },
    { status: 200, body: { items: [{ id: 'b', title: 'B' }] } },
  ]);

  const lists = await fetchTaskLists(host);
  assert.deepEqual(lists, [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.method, 'GET');
  assert.equal(calls[0]?.path, '/tasks/v1/users/@me/lists');
  assert.deepEqual(calls[0]?.query, { maxResults: '100' });
  assert.deepEqual(calls[1]?.query, { maxResults: '100', pageToken: 'tok' });
});

test('fetchTasks asks for completed and hidden tasks and follows pages', async () => {
  const { host, calls } = fakeHost([
    {
      status: 200,
      body: {
        items: [{ id: 't1', title: 'One', status: 'needsAction', due: '2026-12-25T00:00:00.000Z' }],
        nextPageToken: 'p2',
      },
    },
    { status: 200, body: { items: [{ id: 't2', title: 'Two', status: 'completed' }] } },
  ]);

  const tasks = await fetchTasks(host, 'list/with space');
  assert.deepEqual(tasks.map((task) => task.id), ['t1', 't2']);
  assert.equal(calls[0]?.path, '/tasks/v1/lists/list%2Fwith%20space/tasks');
  assert.deepEqual(calls[0]?.query, {
    showCompleted: 'true',
    showHidden: 'true',
    maxResults: '100',
  });
  assert.deepEqual(calls[1]?.query, {
    showCompleted: 'true',
    showHidden: 'true',
    maxResults: '100',
    pageToken: 'p2',
  });
});

test('createTask posts a JSON title and parses the created task', async () => {
  const { host, calls } = fakeHost([
    { status: 200, body: { id: 'new1', title: 'Buy milk', status: 'needsAction' } },
  ]);
  const created = await createTask(host, 'L1', 'Buy milk');
  assert.equal(created?.id, 'new1');
  assert.equal(calls[0]?.method, 'POST');
  assert.equal(calls[0]?.path, '/tasks/v1/lists/L1/tasks');
  assert.equal(calls[0]?.body, JSON.stringify({ title: 'Buy milk' }));
});

test('updateTaskStatus patches only the status field', async () => {
  const { host, calls } = fakeHost([
    { status: 200, body: { id: 'task/1', title: 'Done', status: 'completed', completed: '2026-12-25T00:00:00.000Z' } },
  ]);
  const updated = await updateTaskStatus(host, 'list1', 'task/1', 'completed');
  assert.equal(updated?.status, 'completed');
  assert.equal(calls[0]?.method, 'PATCH');
  assert.equal(calls[0]?.path, '/tasks/v1/lists/list1/tasks/task%2F1');
  assert.equal(calls[0]?.body, JSON.stringify({ status: 'completed' }));
});

test('API error bodies become readable GoogleTasksApiError messages', async () => {
  const { host } = fakeHost([
    {
      status: 403,
      body: {
        error: {
          code: 403,
          message: 'Google Tasks API has not been used in project 123 or it is disabled.',
          status: 'PERMISSION_DENIED',
        },
      },
    },
  ]);
  await assert.rejects(
    () => fetchTasks(host, 'L1'),
    (error: unknown) => (
      error instanceof GoogleTasksApiError
      && error.status === 403
      && error.message === 'Google Tasks API has not been used in project 123 or it is disabled.'
    ),
  );
});
