# TASK QUEST — Mystery Quest implementation

Mystery Quest was added **to the uploaded project**. Existing task management, XP, level, achievement, reminder, dashboard, and progress logic are retained.

## What was added

- A **Mystery Quest** sidebar page with a navy challenge card and soft blue glow.
- **Surprise Me!** selects a random unfinished task (including overdue tasks). Completed tasks are excluded. When at least two tasks are available, the previous selection is not repeated immediately.
- **Accept Quest** remembers the selected original task ID in `taskquest:v1` localStorage. Acceptance does not award XP.
- **Try Another Quest** reveals a different unfinished task, asking for confirmation before replacing an accepted quest.
- **Complete Quest** calls the **existing** one-time task completion function. XP, level, badges, dashboard and progress statistics update through the normal app logic. No bonus or duplicate XP is awarded.
- The accepted selection is cleared when that task is completed or deleted, including through the My Tasks page. Edited task details are displayed automatically.
- Empty and single-task states, mobile layout, and a small reveal animation.

## Files changed

- `src/taskquest/template.html` — new sidebar navigation and view panel.
- `src/taskquest/app.js` — view, selection, actions, events, and integration with existing completion logic.
- `src/taskquest/logic.js` / `logic.d.ts` — pure selection and accepted-ID state functions.
- `src/taskquest/storage.js` — backwards-compatible persistence of the accepted task ID; preserves old saves.
- `src/taskquest/icons.js` — dice icon.
- `src/taskquest/taskquest.css` — feature-only styling.
- `src/taskquest/logic.test.ts` — additional automated test cases.

## How to run on your computer

From the project directory:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. If this project is connected to Lovable through GitHub, commit/push the changed files to the connected branch and verify the sync and publication in Lovable. The public Lovable URL will **not** update merely by downloading this ZIP.

## Test checklist

1. Add Easy, Medium and Hard tasks in My Tasks.
2. Open Mystery Quest, click Surprise Me!, then Try Another Quest — it should choose a different task.
3. Accept a quest and refresh: the accepted quest should remain selected, without increasing XP.
4. Click Complete Quest: the original task is completed and only its normal 10/20/30 XP is earned. Dashboard, Progress and Achievements should update.
5. Confirm that clicking complete again elsewhere does not award more XP.
6. Accept another quest, edit its title in My Tasks, and verify the updated title appears in Mystery Quest.
7. Delete or complete an accepted task in My Tasks; Mystery Quest must clear the accepted selection.
8. Verify the empty state and mobile navigation.

**Verification performed here:** JavaScript syntax checks; direct assertions for selection, state, saving, deletion and XP; and browser DOM interaction checks for random selection, accepting/replacing/completing tasks, persistence across app reinitialization, and mobile layout. A full Vite build was not run here because package installation was unavailable in this environment; please run `npm install`, `npm test`, and `npm run build` locally before submission.

**Important:** The uploaded source code did **not** include a Focus Mode page. No Focus Mode code was removed or changed; it can be integrated separately if you have another version with that feature.
