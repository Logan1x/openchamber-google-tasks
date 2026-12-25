import { connectHost, HostRequestError } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';
import {
  createTask,
  fetchTaskLists,
  fetchTasks,
  GoogleTasksApiError,
  updateTaskStatus,
} from './api.ts';
import {
  bucketTasks,
  countOpenTasks,
  countTaskNodes,
  dueLabel,
  dueTone,
  localDateKey,
  nestTasks,
  type GoogleTask,
  type GoogleTaskList,
  type TaskNode,
  type TaskStatus,
} from './domain/tasks.ts';
import { injectStyles } from './styles.ts';

const SELECTED_LIST_KEY = 'selected-list';

type State = {
  connected: boolean;
  connecting: boolean;
  waitingForAuth: boolean;
  loading: boolean;
  loadingTasks: boolean;
  adding: boolean;
  error: string | null;
  lists: GoogleTaskList[];
  selectedListId: string | null;
  tasks: GoogleTask[];
  showCompleted: boolean;
  busyTaskIds: Set<string>;
  expandedTaskIds: Set<string>;
};

type Ui = {
  refreshBtn: HTMLButtonElement;
  banner: HTMLDivElement;
  connectSection: HTMLElement;
  connectBtn: HTMLButtonElement;
  authHint: HTMLParagraphElement;
  mainSection: HTMLElement;
  picker: HTMLSelectElement;
  addForm: HTMLFormElement;
  addInput: HTMLInputElement;
  addBtn: HTMLButtonElement;
  tasks: HTMLDivElement;
  footer: HTMLDivElement;
  completedToggle: HTMLButtonElement;
};

const host = connectHost();
const root = document.querySelector<HTMLElement>('#root');
if (!root) throw new Error('Missing #root element.');

injectStyles();

let ui!: Ui;
let mounted = false;
let dataSeq = 0;

const state: State = {
  connected: false,
  connecting: false,
  waitingForAuth: false,
  loading: false,
  loadingTasks: false,
  adding: false,
  error: null,
  lists: [],
  selectedListId: null,
  tasks: [],
  showCompleted: false,
  busyTaskIds: new Set<string>(),
  expandedTaskIds: new Set<string>(),
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const checkIcon = (size: number): string => (
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="m9 11 3 3L22 4"/></svg>`
);

const chevronIcon = (expanded: boolean): string => (
  `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${expanded ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'}"/></svg>`
);

const subtaskMark = (): HTMLElement => {
  const mark = el('span', 'gt-subtask-mark');
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', 'Subtask');
  mark.title = 'Subtask';
  mark.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>';
  return mark;
};

const describeError = (error: unknown): string => {
  if (error instanceof GoogleTasksApiError) return error.message;
  if (error instanceof HostRequestError) {
    switch (error.code) {
      case 'DISCONNECTED':
        return 'Your Google connection expired. Connect again to continue.';
      case 'NOT_GRANTED':
        return 'OpenChamber has not granted this extension network access. Re-approve it in Settings → Extensions.';
      case 'NO_INTEGRATION':
        return 'This extension has no Google integration configured. Reinstall or check Settings → Extensions.';
      case 'HOST_TIMEOUT':
        return 'OpenChamber took too long to answer. Try again.';
      case 'RESPONSE_TOO_LARGE':
        return 'Google returned too much data to show.';
      case 'BAD_PATH':
        return 'OpenChamber blocked the request path.';
      case 'HOST_UNAVAILABLE':
        return 'OpenChamber is not reachable right now. Reopen this panel.';
      default: {
        const message = error.message.trim() || 'OpenChamber could not complete that request.';
        if (/client id/i.test(message)) {
          return `${message} Add your Google OAuth client ID and secret in Settings → Integrations.`;
        }
        return message;
      }
    }
  }
  return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';
};

const readSelectedList = async (): Promise<string | null> => {
  try {
    const value = await host.storage.get(SELECTED_LIST_KEY);
    return typeof value === 'string' && value.length > 0 ? value : null;
  } catch {
    return null;
  }
};

const saveSelectedList = async (listId: string): Promise<void> => {
  try {
    await host.storage.set(SELECTED_LIST_KEY, listId);
  } catch {
    // A preference write failing should never break the panel.
  }
};

const updateBadge = (): void => {
  void host.setBadge(countOpenTasks(state.tasks) || null).catch(() => undefined);
};

const buildUi = (): Ui => {
  const panel = el('div', 'gt-panel');

  const header = el('header', 'gt-header');
  header.append(el('h1', 'gt-title', 'Google Tasks'));
  const refreshBtn = el('button', 'gt-btn gt-btn-ghost gt-btn-sm', 'Refresh');
  refreshBtn.type = 'button';
  header.append(refreshBtn);

  const banner = el('div', 'gt-banner');
  banner.hidden = true;
  banner.dataset.tone = 'error';

  const connectSection = el('section', 'gt-connect');
  connectSection.hidden = true;
  const iconWrap = el('div', 'gt-connect-icon');
  iconWrap.innerHTML = checkIcon(24);
  const connectHeading = el('h2', undefined, 'Connect Google Tasks');
  const connectCopy = el('p', 'gt-copy', 'See your lists and finish tasks without leaving OpenChamber.');
  const connectHint = el('p', 'gt-hint');
  const hintStrong = el('strong', undefined, 'Settings → Integrations');
  connectHint.append('Sign-in uses a Google OAuth client you add in ', hintStrong, '. Copy the redirect URI shown on that card into your Google Cloud OAuth client.');
  const connectBtn = el('button', 'gt-btn gt-btn-primary', 'Connect Google Tasks');
  connectBtn.type = 'button';
  const authHint = el('p', 'gt-auth-hint', 'Waiting for Google sign-in… finish in the browser window, then come back here.');
  authHint.hidden = true;
  connectSection.append(iconWrap, connectHeading, connectCopy, connectHint, connectBtn, authHint);

  const mainSection = el('section', 'gt-main');
  mainSection.hidden = true;

  const toolbar = el('div', 'gt-toolbar');
  const pickerLabel = el('label', 'gt-sr-only', 'Task list');
  pickerLabel.htmlFor = 'gt-list-select';
  const picker = el('select', 'gt-select');
  picker.id = 'gt-list-select';
  toolbar.append(pickerLabel, picker);

  const addForm = el('form', 'gt-add-form');
  const addInput = el('input', 'gt-add-input');
  addInput.type = 'text';
  addInput.placeholder = 'Add a task…';
  addInput.setAttribute('aria-label', 'New task title');
  addInput.maxLength = 1024;
  addInput.autocomplete = 'off';
  const addBtn = el('button', 'gt-btn gt-btn-primary', 'Add');
  addBtn.type = 'submit';
  addForm.append(addInput, addBtn);

  const tasks = el('div', 'gt-tasks');
  tasks.setAttribute('aria-label', 'Tasks');

  const footer = el('div', 'gt-footer');
  footer.hidden = true;
  const completedToggle = el('button', 'gt-completed-toggle');
  completedToggle.type = 'button';
  footer.append(completedToggle);

  mainSection.append(toolbar, addForm, tasks, footer);
  panel.append(header, banner, connectSection, mainSection);
  root.append(panel);

  return {
    refreshBtn,
    banner,
    connectSection,
    connectBtn,
    authHint,
    mainSection,
    picker,
    addForm,
    addInput,
    addBtn,
    tasks,
    footer,
    completedToggle,
  };
};

const addEmpty = (title: string, copy: string, icon: boolean = true): void => {
  const empty = el('div', 'gt-empty');
  if (icon) {
    const iconWrap = el('span');
    iconWrap.innerHTML = checkIcon(24);
    empty.append(iconWrap);
  }
  empty.append(el('div', 'gt-empty-title', title), el('div', 'gt-empty-copy', copy));
  ui.tasks.append(empty);
};

const makeLoading = (message: string): HTMLElement => {
  const loading = el('div', 'gt-loading');
  const spinner = el('span', 'gt-spinner');
  spinner.setAttribute('aria-hidden', 'true');
  const label = el('span', undefined, message);
  loading.append(spinner, label);
  return loading;
};

const handleError = (error: unknown): void => {
  if (error instanceof HostRequestError && error.code === 'DISCONNECTED') {
    dataSeq += 1;
    state.connected = false;
    state.connecting = false;
    state.waitingForAuth = false;
    state.loading = false;
    state.loadingTasks = false;
    state.adding = false;
    state.lists = [];
    state.selectedListId = null;
    state.tasks = [];
    state.showCompleted = false;
    state.busyTaskIds.clear();
    state.expandedTaskIds.clear();
    state.error = 'Your Google connection expired. Connect again to continue.';
    void host.setBadge(null).catch(() => undefined);
    return;
  }
  state.error = describeError(error);
};

const connect = async (): Promise<void> => {
  if (state.connecting) return;
  state.connecting = true;
  state.waitingForAuth = false;
  state.error = null;
  renderConnectionView();
  renderBanner();
  try {
    await host.oauthStart();
    if (!state.connected) state.waitingForAuth = true;
  } catch (error) {
    state.error = describeError(error);
    state.waitingForAuth = false;
  } finally {
    state.connecting = false;
    renderConnectionView();
    renderBanner();
  }
};

const loadAll = async (): Promise<void> => {
  if (!state.connected) return;
  const seq = ++dataSeq;
  state.loading = true;
  state.loadingTasks = false;
  state.adding = false;
  state.error = null;
  state.showCompleted = false;
  state.tasks = [];
  state.busyTaskIds.clear();
  renderConnectionView();
  renderBanner();
  renderPicker();
  updateControls();
  renderTasks();
  renderFooter();
  void host.setBadge(null).catch(() => undefined);

  try {
    const lists = await fetchTaskLists(host);
    if (seq !== dataSeq) return;
    state.lists = lists;

    let selected = state.selectedListId;
    if (!selected || !lists.some((list) => list.id === selected)) {
      const stored = await readSelectedList();
      if (seq !== dataSeq) return;
      selected = stored && lists.some((list) => list.id === stored) ? stored : (lists[0]?.id ?? null);
      state.selectedListId = selected;
    }
    renderPicker();
    state.loading = false;

    if (!selected) {
      state.loadingTasks = false;
      renderAll();
      return;
    }

    state.loadingTasks = true;
    renderTasks();
    updateControls();

    const tasks = await fetchTasks(host, selected);
    if (seq !== dataSeq) return;
    state.tasks = tasks;
    state.loading = false;
    state.loadingTasks = false;
    state.error = null;
    renderAll();
    updateBadge();
  } catch (error) {
    if (seq !== dataSeq) return;
    state.loading = false;
    state.loadingTasks = false;
    handleError(error);
    renderAll();
  }
};

const selectList = async (listId: string): Promise<void> => {
  if (!listId || !state.connected || listId === state.selectedListId) return;
  const seq = ++dataSeq;
  state.selectedListId = listId;
  state.tasks = [];
  state.showCompleted = false;
  state.error = null;
  state.busyTaskIds.clear();
  state.expandedTaskIds.clear();
  state.loadingTasks = true;
  void saveSelectedList(listId);
  renderPicker();
  renderBanner();
  updateControls();
  renderTasks();
  renderFooter();
  void host.setBadge(null).catch(() => undefined);

  try {
    const tasks = await fetchTasks(host, listId);
    if (seq !== dataSeq || state.selectedListId !== listId) return;
    state.tasks = tasks;
    state.loadingTasks = false;
    state.error = null;
    renderAll();
    updateBadge();
  } catch (error) {
    if (seq !== dataSeq || state.selectedListId !== listId) return;
    state.loadingTasks = false;
    handleError(error);
    renderAll();
  }
};

const toggleTask = async (task: GoogleTask, completed: boolean): Promise<void> => {
  const listId = state.selectedListId;
  if (!listId || !state.connected || state.busyTaskIds.has(task.id)) return;
  const nextStatus: TaskStatus = completed ? 'completed' : 'needsAction';

  state.busyTaskIds.add(task.id);
  state.error = null;
  renderBanner();
  renderTasks();

  try {
    await updateTaskStatus(host, listId, task.id, nextStatus);
    state.busyTaskIds.delete(task.id);
    if (state.selectedListId !== listId) return;
    state.tasks = state.tasks.map((item) => (
      item.id === task.id
        ? {
            ...item,
            status: nextStatus,
            completed: completed ? new Date().toISOString() : undefined,
          }
        : item
    ));
    state.error = null;
    renderBanner();
    renderTasks();
    renderFooter();
    updateBadge();
  } catch (error) {
    state.busyTaskIds.delete(task.id);
    if (state.selectedListId !== listId) return;
    handleError(error);
    renderAll();
  }
};

const toggleNotes = (taskId: string): void => {
  if (state.expandedTaskIds.has(taskId)) {
    state.expandedTaskIds.delete(taskId);
  } else {
    state.expandedTaskIds.add(taskId);
  }
  renderTasks();
  for (const button of ui.tasks.querySelectorAll<HTMLButtonElement>('.gt-notes-toggle')) {
    if (button.dataset.notesToggle === taskId) {
      button.focus();
      break;
    }
  }
};

const addTask = async (): Promise<void> => {
  const title = ui.addInput.value.trim();
  const listId = state.selectedListId;
  if (!title || !listId || !state.connected || state.adding || state.loading || state.loadingTasks) return;

  state.adding = true;
  state.error = null;
  renderBanner();
  updateControls();

  try {
    const created = await createTask(host, listId, title);
    state.adding = false;
    if (state.selectedListId !== listId) {
      updateControls();
      return;
    }
    if (created) {
      state.tasks = [...state.tasks, created];
    } else {
      const tasks = await fetchTasks(host, listId);
      state.adding = false;
      if (state.selectedListId !== listId) {
        updateControls();
        return;
      }
      state.tasks = tasks;
    }
    ui.addInput.value = '';
    state.error = null;
    renderBanner();
    updateControls();
    renderTasks();
    renderFooter();
    updateBadge();
    ui.addInput.focus();
  } catch (error) {
    state.adding = false;
    if (state.selectedListId !== listId) {
      updateControls();
      return;
    }
    handleError(error);
    renderAll();
  }
};

function renderConnectionView(): void {
  if (!ui) return;
  ui.connectSection.hidden = state.connected;
  ui.mainSection.hidden = !state.connected;
  ui.refreshBtn.hidden = !state.connected;
  ui.connectBtn.disabled = state.connecting;
  ui.connectBtn.textContent = state.connecting ? 'Opening Google sign-in…' : 'Connect Google Tasks';
  ui.authHint.hidden = !state.waitingForAuth || state.connecting || state.connected;
}

function renderBanner(): void {
  ui.banner.hidden = !state.error;
  ui.banner.textContent = state.error ?? '';
}

function renderPicker(): void {
  ui.picker.replaceChildren();
  if (state.lists.length === 0) {
    const emptyOption = el('option', undefined, state.connected ? 'No task lists' : 'Task list');
    emptyOption.value = '';
    ui.picker.append(emptyOption);
    ui.picker.value = '';
    ui.picker.disabled = true;
    return;
  }
  for (const list of state.lists) {
    const option = el('option', undefined, list.title || 'Untitled list');
    option.value = list.id;
    ui.picker.append(option);
  }
  ui.picker.value = state.selectedListId ?? '';
  ui.picker.disabled = state.loading || state.loadingTasks;
}

function updateControls(): void {
  const busy = state.loading || state.loadingTasks;
  ui.refreshBtn.disabled = !state.connected || busy;
  ui.refreshBtn.textContent = busy ? 'Refreshing…' : 'Refresh';
  ui.picker.disabled = !state.connected || busy || state.lists.length === 0;
  const addDisabled = !state.connected || busy || state.adding || !state.selectedListId;
  ui.addInput.disabled = addDisabled;
  ui.addBtn.disabled = addDisabled || ui.addInput.value.trim().length === 0;
  ui.addBtn.textContent = state.adding ? 'Adding…' : 'Add';
}

function buildTaskRow(task: GoogleTask, today: string, detachedSubtask: boolean): HTMLElement {
  const done = task.status === 'completed';
  const title = task.title.trim() || '(No title)';
  const busy = state.busyTaskIds.has(task.id);
  const notes = task.notes?.trim() ?? '';
  const hasNotes = notes.length > 0;
  const expanded = hasNotes && state.expandedTaskIds.has(task.id);

  const row = el('div', 'gt-task');
  if (done) row.classList.add('gt-task-done');

  const checkbox = el('input', 'gt-checkbox');
  checkbox.type = 'checkbox';
  checkbox.checked = done;
  checkbox.disabled = busy;
  checkbox.setAttribute('aria-label', done ? `Mark “${title}” as not done` : `Mark “${title}” as done`);
  checkbox.addEventListener('change', () => {
    void toggleTask(task, checkbox.checked);
  });

  const main = el('div', 'gt-task-main');
  const line = el('div', 'gt-task-line');
  if (detachedSubtask) line.append(subtaskMark());
  const titleNode = el('div', 'gt-task-title', title);
  line.append(titleNode);

  const dueText = dueLabel(task.due, today);
  if (dueText) {
    const tone = done ? 'none' : dueTone(task.due, today);
    const dueNode = el('span', tone === 'none' ? 'gt-due' : `gt-due gt-due-${tone}`, dueText);
    line.append(dueNode);
  }

  if (hasNotes) {
    const toggle = el('button', 'gt-notes-toggle');
    toggle.type = 'button';
    toggle.dataset.notesToggle = task.id;
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    toggle.setAttribute('aria-label', expanded ? `Hide description for ${title}` : `Show description for ${title}`);
    toggle.title = expanded ? 'Hide description' : 'Show description';
    toggle.innerHTML = chevronIcon(expanded);
    toggle.addEventListener('click', () => {
      toggleNotes(task.id);
    });
    line.append(toggle);
  }

  main.append(line);
  if (expanded) main.append(el('div', 'gt-task-notes', notes));
  row.append(checkbox, main);
  return row;
}

function appendTaskNode(container: HTMLElement, node: TaskNode, today: string): void {
  container.append(buildTaskRow(node.task, today, node.detachedSubtask));
  if (node.children.length > 0) {
    const children = el('div', 'gt-task-children');
    for (const child of node.children) appendTaskNode(children, child, today);
    container.append(children);
  }
}

function appendGroup(title: string, nodes: readonly TaskNode[], today: string): number {
  const total = countTaskNodes(nodes);
  if (total === 0) return 0;
  const section = el('section', 'gt-group');
  const head = el('div', 'gt-group-head');
  head.append(
    el('span', 'gt-group-title', title),
    el('span', 'gt-group-count', String(total)),
  );
  section.append(head);
  for (const node of nodes) appendTaskNode(section, node, today);
  ui.tasks.append(section);
  return total;
}

function renderTasks(): void {
  const today = localDateKey(new Date());
  const buckets = bucketTasks(state.tasks, today);
  ui.tasks.replaceChildren();

  if (!state.connected) return;
  if (state.loading || (state.loadingTasks && state.tasks.length === 0)) {
    ui.tasks.append(makeLoading(state.loading ? 'Loading your lists…' : 'Loading tasks…'));
    return;
  }
  if (state.lists.length === 0 && state.tasks.length === 0) {
    addEmpty('No task lists', 'Create a list in Google Tasks and it will show up here.');
    return;
  }

  let rendered = 0;
  rendered += appendGroup('Overdue', nestTasks(buckets.overdue), today);
  rendered += appendGroup('Today', nestTasks(buckets.today), today);
  rendered += appendGroup('Upcoming', nestTasks(buckets.upcoming), today);
  rendered += appendGroup('No due date', nestTasks(buckets.noDate), today);
  if (state.showCompleted && buckets.completed.length > 0) {
    rendered += appendGroup('Completed', nestTasks(buckets.completed), today);
  }

  if (rendered === 0) {
    if (buckets.completed.length > 0) {
      addEmpty('All clear', 'Nothing open in this list.');
    } else {
      addEmpty('No tasks yet', 'Add a task above to get started.');
    }
  }
}

function renderFooter(): void {
  const completedCount = state.tasks.filter((task) => task.status === 'completed').length;
  const hideFooter = (
    !state.connected
    || state.loading
    || state.loadingTasks
    || completedCount === 0
    || state.lists.length === 0
  );
  ui.footer.hidden = hideFooter;
  ui.completedToggle.textContent = state.showCompleted
    ? `Hide completed (${completedCount})`
    : `Show completed (${completedCount})`;
  ui.completedToggle.setAttribute('aria-expanded', state.showCompleted ? 'true' : 'false');
}

function renderAll(): void {
  if (!ui) return;
  renderConnectionView();
  renderBanner();
  renderPicker();
  updateControls();
  renderTasks();
  renderFooter();
}

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  if (mounted) return;
  mounted = true;
  state.connected = Boolean(ctx.connection?.connected);
  ui = buildUi();

  ui.connectBtn.addEventListener('click', () => {
    void connect();
  });
  ui.refreshBtn.addEventListener('click', () => {
    void loadAll();
  });
  ui.picker.addEventListener('change', () => {
    void selectList(ui.picker.value);
  });
  ui.addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void addTask();
  });
  ui.addInput.addEventListener('input', () => {
    updateControls();
  });
  ui.completedToggle.addEventListener('click', () => {
    state.showCompleted = !state.showCompleted;
    renderTasks();
    renderFooter();
  });

  renderAll();

  host.onConnection((connection) => {
    if (connection.connected) {
      const wasConnected = state.connected;
      state.connected = true;
      state.connecting = false;
      state.waitingForAuth = false;
      if (!wasConnected) {
        state.error = null;
        renderAll();
        void loadAll();
      }
      return;
    }

    dataSeq += 1;
    state.connected = false;
    state.connecting = false;
    state.waitingForAuth = false;
    state.loading = false;
    state.loadingTasks = false;
    state.adding = false;
    state.error = null;
    state.lists = [];
    state.selectedListId = null;
    state.tasks = [];
    state.showCompleted = false;
    state.busyTaskIds.clear();
    state.expandedTaskIds.clear();
    void host.setBadge(null).catch(() => undefined);
    renderAll();
  });

  if (state.connected && !state.loading) void loadAll();
});

window.addEventListener('pagehide', () => host.dispose());
