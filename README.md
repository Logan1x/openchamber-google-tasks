# Google Tasks for OpenChamber

A narrow sidebar panel for [OpenChamber](https://openchamber.dev) that shows your Google Tasks. It stays in the panel rail — no full-screen page — so you can glance at and tick off tasks while you work.

![Google Tasks panel screenshot](docs/screenshot.png)

## Features

- Switches between your Google task lists and remembers the last selected list.
- Groups open tasks into **Overdue**, **Today**, **Upcoming**, and **No due date**.
- Shows completed tasks behind a **Show completed** toggle.
- Adds tasks from the panel (title only).
- Completes and reopens tasks with the checkbox.
- Tasks with a description show a chevron button that expands the notes inline.
- Subtasks nest under their parent with a thin guide line when both are in the same section (including **Completed**). If the parent is in another section or missing, the subtask appears as a normal row with a small ↳ marker.
- Puts the number of open tasks in the current list on the panel rail icon.

All network calls go between OpenChamber and the Google Tasks API. The extension has no backend, no telemetry, and stores no credentials; OpenChamber owns the OAuth token. The only preference it saves in OpenChamber storage is the selected list ID.

## Requirements

- OpenChamber `2.11.2` or newer (web or desktop). Extensions are not loaded in VS Code.
- A Google account and a Google Cloud OAuth client (one-time setup below).

## Install

### From GitHub

In OpenChamber open **Settings → Extensions → Add** and paste:

```text
https://github.com/Logan1x/openchamber-google-tasks.git
```

Or click the install link on desktop:

```text
openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2FLogan1x%2Fopenchamber-google-tasks.git
```

Approve the **network** capability when asked. That is the only capability the extension requests (it is added automatically by the Google integration).

### From a local checkout

```bash
git clone https://github.com/Logan1x/openchamber-google-tasks.git
cd openchamber-google-tasks
npm install
npm run check
```

Then add the folder in **Settings → Extensions → Add** and approve the **network** capability. Folder installs run live: edit, rebuild with `npm run build`, and reload the panel. The built `panel/main.js` is kept in the repository so a plain clone or git install works without building.

### From a zip

Clone or download the repository, zip the folder without `node_modules`, and upload or extract it, or just add the extracted folder in **Settings → Extensions → Add**.

## One-time Google setup

OpenChamber runs the OAuth flow and keeps the token; the panel never sees it.

1. In [Google Cloud Console](https://console.cloud.google.com/), pick or create a project.
2. Enable the **Google Tasks API** under **APIs & Services → Library**.
3. Configure the OAuth consent screen for external users and add your own Google account as a **Test user**. Add the scope `https://www.googleapis.com/auth/tasks`. While the app is in Testing mode Google may expire refresh tokens after 7 days; reconnect in Settings → Integrations if that happens.
4. Create an OAuth client:
   - Application type: **Web application**
   - Authorized redirect URI: copy the exact **redirect URI** shown on the extension's card in OpenChamber **Settings → Integrations**. It looks like `http://127.0.0.1:<port>/api/guests/google-tasks/oauth/callback`, where the port is your local OpenChamber server's port.
   - If OpenChamber's local port changes, update the redirect URI to the new value shown on the card.
5. In OpenChamber open **Settings → Integrations → Google Tasks**, paste the **Client ID** and **Client secret**, save, and click **Connect**. Sign in with Google and approve the `https://www.googleapis.com/auth/tasks` scope.
6. Open the **Google Tasks** icon on the panel rail.

The manifest asks Google for `access_type=offline&prompt=consent` so Google issues a refresh token. OpenChamber refreshes it automatically when the access token expires. To disconnect, use **Settings → Integrations** or revoke access from your Google account.

## How it works

The panel runs in a sandboxed iframe and talks to OpenChamber through [`@openchamber/sdk`](https://www.npmjs.com/package/@openchamber/sdk). Google access goes through `contributes.integration.oauth`:

- Authorize URL: Google OAuth authorize endpoint with `access_type=offline&prompt=consent`
- Token URL: `https://oauth2.googleapis.com/token`
- API origin: `https://tasks.googleapis.com`
- Scope: `https://www.googleapis.com/auth/tasks`

Calls are made with `host.request`, which attaches the bearer token and refreshes it on `401`:

- `GET /tasks/v1/users/@me/lists`
- `GET /tasks/v1/lists/{listId}/tasks?showCompleted=true&showHidden=true`
- `POST /tasks/v1/lists/{listId}/tasks`
- `PATCH /tasks/v1/lists/{listId}/tasks/{taskId}` with `{ "status": "completed" | "needsAction" }`

Google Tasks stores due dates as midnight UTC timestamps. The panel reads the date portion (`YYYY-MM-DD`) directly so a local timezone never shifts a day. Task/subtask arrangement and section grouping live in `src/domain/tasks.ts` as pure functions with unit tests.

## Development

```bash
npm install
npm run check   # typecheck, unit tests, and esbuild bundle
npm run build   # writes panel/main.js from src/main.ts
```

### Layout

```text
package.json             manifest (panel + Google OAuth integration)
icon.svg                 custom mask-ready checklist rail icon
panel/index.html         HTML shell
panel/main.js            built browser bundle (esbuild IIFE)
scripts/build.mjs        esbuild config
src/main.ts              panel UI and state
src/api.ts               Google Tasks REST calls through host.request
src/domain/tasks.ts      task types, date grouping, nesting, parsing (no DOM/SDK)
src/styles.ts            panel CSS using OpenChamber host theme tokens
test/                    node:test unit tests
docs/screenshot.png      panel preview
```

### Releasing updates

Bump `version` in `package.json` and push. Git installs can update from **Settings → Extensions** when the repository version is newer than the installed version.

## License

MIT — see [LICENSE](LICENSE).
