# TASK QUEST — Focus Mode implementation and verification

The existing TASK QUEST project was extended; Mystery Quest and all other pages were retained. The code is still the same original Vite/TanStack project with a vanilla JavaScript TASK QUEST UI.

## What changed

- `src/taskquest/template.html`: a new **Focus Mode** sidebar item and content section.
- `src/taskquest/app.js`: task dropdown, study/break controls, circular timer UI, responsive text, timer updates and notifications.
- `src/taskquest/focus.js`: small, separately testable study/break timing and statistics logic.
- `src/taskquest/focus.test.mjs`: seven pure JavaScript tests (`node --test src/taskquest/focus.test.mjs`).
- `src/taskquest/icons.js`: timer, play, pause, reset, and break icons.
- `src/taskquest/taskquest.css`: Focus Mode-only navy/soft blue-glow styling and mobile layout.

## Behavior

- Select any **unfinished task** from the existing task list (including overdue tasks). Completed tasks cannot be selected.
- Study for **25 minutes** using Start, Pause, Resume, Reset. The time is based on a wall-clock deadline so it keeps accurate time across tab switches and page reloads.
- Only after the full study countdown expires does it count as a completed study session; the app shows **Start 5-Minute Break**. After a 5-minute break, the user can start another session.
- Two daily counters show **sessions completed today** and **focus minutes completed today** (25 minutes per completed session).
- Stats and timer state use a **separate localStorage key** (`taskquest:focus:v1`). Existing tasks/XP/achievements remain under `taskquest:v1`. Finishing a focus session does **not** complete a task or award XP.
- When a selected task is completed/deleted elsewhere in TASK QUEST, the timer pauses and clears the invalid selection. Mystery Quest is unchanged.

## How to run

From the project root after installing Node.js:

```bash
npm install
npm run dev
```

To run the included Focus Mode unit tests without extra packages:

```bash
node --test src/taskquest/focus.test.mjs
```

Also run `npm test` and `npm run build` on your computer once dependencies are installed. This zip contains no `node_modules` directory.

## Verification performed

- **Automated pure-function tests:** 7 of 7 passed via `node --test` on 30 November 2026.
- **Browser UI checks:** the real `template.html`, `taskquest.css`, and JavaScript modules were loaded directly in Chromium in a test harness. Checks passed for task selection, timer Start/Pause/Resume/Reset, reload persistence, study completion and daily statistics, break mode, preserving XP, existing Mystery Quest actions, and mobile navigation/layout.
- For expiry tests, the test harness **advanced the saved countdown deadline** rather than waiting 25 + 5 real minutes. Thus the UI completion screenshot is a **simulated expiry test**, not evidence of someone studying for 25 minutes. No production timer length was shortened.
- **Limitation:** A full Vite build was not run in this environment because `registry.npmjs.org` could not be reached for dependencies (DNS EAI_AGAIN). Perform the Vite build on a connected computer before final submission.

## Screenshots (example test data)

Files are in `docs/screenshots/`:

- `focus-mode-desktop.png`: study timer with a selected pending task.
- `focus-mode-running.png`: running study timer.
- `focus-mode-break.png`: 5-minute break mode.
- `focus-mode-completion-test.png`: completed-session state with 1 session/25 minutes after **simulated expiry**.
- `focus-mode-mobile.png`: mobile layout.

These are **screenshots of the modified local version**, not the currently published Lovable URL. The sample tasks are QA/test data. Publish or sync this repository before claiming the public website has Focus Mode.

## Suggested report captions

- *Figure: Focus Mode study interface with a selected academic task (local prototype).*
- *Figure: Focus Mode break interface after study completion (local prototype).*
- *Figure: Focus session completion and daily statistics in an accelerated timer-expiry test.*

Keep the actual ChatGPT prompt, final response, and your own local tests as evidence for the required AI Interaction and Learning Record. Record only real errors, fixes, and actions.
