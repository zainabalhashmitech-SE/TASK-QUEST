/**
 * TASK QUEST — core rules (pure functions, no DOM).
 * Everything that decides XP, levels, statuses and achievements lives here
 * so it can be tested in isolation and shared by the UI.
 */

export const XP_REWARDS = Object.freeze({ easy: 10, medium: 20, hard: 30 });
export const DIFFICULTIES = Object.freeze(["easy", "medium", "hard"]);
export const XP_PER_LEVEL = 50;
/** A pending task is "due soon" when its deadline is within this window. */
export const DUE_SOON_MS = 24 * 60 * 60 * 1000;

export const ACHIEVEMENTS = Object.freeze([
  {
    id: "first-step",
    title: "First Step",
    description: "Complete your first task.",
    icon: "footprints",
    target: 1,
    metric: (state) => state.stats.completed,
    unit: "tasks",
  },
  {
    id: "productive-student",
    title: "Productive Student",
    description: "Complete five tasks.",
    icon: "star",
    target: 5,
    metric: (state) => state.stats.completed,
    unit: "tasks",
  },
  {
    id: "task-master",
    title: "Task Master",
    description: "Complete ten tasks.",
    icon: "crown",
    target: 10,
    metric: (state) => state.stats.completed,
    unit: "tasks",
  },
  {
    id: "hard-worker",
    title: "Hard Worker",
    description: "Complete five Hard tasks.",
    icon: "flame",
    target: 5,
    metric: (state) => state.stats.hardCompleted,
    unit: "hard tasks",
  },
  {
    id: "level-up",
    title: "Level Up",
    description: "Reach Level 5.",
    icon: "trophy",
    target: 5,
    metric: (state) => levelFromXp(state.xp),
    unit: "level",
  },
]);

/* ---------- XP & levels ---------- */

export function xpForDifficulty(difficulty) {
  return XP_REWARDS[difficulty] ?? 0;
}

export function levelFromXp(xp) {
  const safe = Math.max(0, Math.floor(Number(xp) || 0));
  return Math.floor(safe / XP_PER_LEVEL) + 1;
}

export function levelInfo(xp) {
  const safe = Math.max(0, Math.floor(Number(xp) || 0));
  const level = levelFromXp(safe);
  const current = safe % XP_PER_LEVEL;
  return {
    xp: safe,
    level,
    current,
    required: XP_PER_LEVEL,
    remaining: XP_PER_LEVEL - current,
    percent: Math.round((current / XP_PER_LEVEL) * 100),
    nextLevelAt: level * XP_PER_LEVEL,
  };
}

/* ---------- Task status ---------- */

export function dueTime(task) {
  const t = new Date(task.due).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/** "completed" | "overdue" | "pending" */
export function taskStatus(task, now = Date.now()) {
  if (task.completed) return "completed";
  return dueTime(task) < now ? "overdue" : "pending";
}

export function isDueSoon(task, now = Date.now()) {
  if (task.completed) return false;
  const diff = dueTime(task) - now;
  return diff >= 0 && diff <= DUE_SOON_MS;
}

export function filterTasks(tasks, filter, now = Date.now()) {
  const byDue = (a, b) => dueTime(a) - dueTime(b);
  const byCompleted = (a, b) =>
    new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime();

  if (filter === "completed") {
    return tasks.filter((t) => t.completed).sort(byCompleted);
  }
  if (filter === "pending" || filter === "overdue") {
    return tasks.filter((t) => taskStatus(t, now) === filter).sort(byDue);
  }
  const open = tasks.filter((t) => !t.completed).sort(byDue);
  const done = tasks.filter((t) => t.completed).sort(byCompleted);
  return [...open, ...done];
}

/* ---------- Validation & creation ---------- */

export function validateTaskInput(input, { now = Date.now(), isNew = true } = {}) {
  const errors = {};
  const title = String(input.title ?? "").trim();
  const description = String(input.description ?? "").trim();

  if (!title) errors.title = "Please give your task a title.";
  else if (title.length > 100) errors.title = "Keep the title under 100 characters.";

  if (description.length > 500) errors.description = "Keep the description under 500 characters.";

  if (!input.due) {
    errors.due = "Choose a due date and time.";
  } else {
    const t = new Date(input.due).getTime();
    if (Number.isNaN(t)) errors.due = "That date doesn't look right.";
    else if (isNew && t < now - 60 * 1000) errors.due = "Pick a deadline in the future.";
  }

  if (!DIFFICULTIES.includes(input.difficulty)) errors.difficulty = "Choose a difficulty level.";

  return errors;
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createTask(input, now = Date.now(), id = makeId()) {
  const stamp = new Date(now).toISOString();
  return {
    id,
    title: String(input.title).trim(),
    description: String(input.description ?? "").trim(),
    due: input.due,
    difficulty: input.difficulty,
    completed: false,
    completedAt: null,
    xpAwarded: 0,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/* ---------- State transitions (immutable) ---------- */

export function createInitialState() {
  return {
    version: 1,
    name: "Student",
    tasks: [],
    xp: 0,
    level: 1,
    stats: { completed: 0, hardCompleted: 0 },
    achievements: {},
    notified: {},
    // Only the original task ID is stored: no duplicate task or extra XP.
    mysteryQuestId: null,
  };
}

export function addTask(state, task) {
  return { ...state, tasks: [task, ...state.tasks] };
}

export function editTask(state, id, input, now = Date.now()) {
  const notified = { ...state.notified };
  const tasks = state.tasks.map((task) => {
    if (task.id !== id) return task;
    const due = input.due;
    if (due !== task.due) delete notified[id];
    return {
      ...task,
      title: String(input.title).trim(),
      description: String(input.description ?? "").trim(),
      due,
      // XP is locked in once awarded, so difficulty can't change afterwards.
      difficulty: task.completed ? task.difficulty : input.difficulty,
      updatedAt: new Date(now).toISOString(),
    };
  });
  return { ...state, tasks, notified };
}

export function removeTask(state, id) {
  const notified = { ...state.notified };
  delete notified[id];
  return {
    ...state,
    tasks: state.tasks.filter((t) => t.id !== id),
    notified,
    mysteryQuestId: state.mysteryQuestId === id ? null : state.mysteryQuestId,
  };
}

/* ---------- Mystery Quest ---------- */

/** Any unfinished task can be a Mystery Quest, including overdue tasks. */
export function mysteryEligibleTasks(tasks) {
  return tasks.filter((task) => !task.completed);
}

/** Select a different open task when alternatives exist; no task is copied. */
export function pickMysteryTask(tasks, previousId = null, random = Math.random) {
  const eligible = mysteryEligibleTasks(tasks);
  const choices = eligible.length > 1
    ? eligible.filter((task) => task.id !== previousId)
    : eligible;
  if (!choices.length) return null;
  const roll = Number(random());
  const index = Number.isFinite(roll)
    ? Math.min(choices.length - 1, Math.max(0, Math.floor(roll * choices.length)))
    : 0;
  return choices[index];
}

/** Acceptance does not alter XP, task status, deadlines or achievements. */
export function acceptMysteryQuest(state, id) {
  if (!state.tasks.some((task) => task.id === id && !task.completed)) return state;
  return { ...state, mysteryQuestId: id };
}

export function clearMysteryQuest(state) {
  return state.mysteryQuestId === null ? state : { ...state, mysteryQuestId: null };
}

export function unlockAchievements(state, now = Date.now()) {
  const achievements = { ...state.achievements };
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!achievements[a.id] && a.metric(state) >= a.target) {
      achievements[a.id] = new Date(now).toISOString();
      unlocked.push(a);
    }
  }
  return { state: unlocked.length ? { ...state, achievements } : state, unlocked };
}

/**
 * Completes a task and awards XP exactly once.
 * Calling it again for the same task returns awarded: 0 and the same state.
 */
export function completeTask(state, id, now = Date.now()) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task || task.completed || task.xpAwarded > 0) {
    return { state, awarded: 0, leveledUp: false, level: levelFromXp(state.xp), unlocked: [] };
  }

  const awarded = xpForDifficulty(task.difficulty);
  const levelBefore = levelFromXp(state.xp);
  const xp = state.xp + awarded;
  const level = levelFromXp(xp);
  const stamp = new Date(now).toISOString();

  const next = {
    ...state,
    xp,
    level,
    mysteryQuestId: state.mysteryQuestId === id ? null : state.mysteryQuestId,
    stats: {
      completed: state.stats.completed + 1,
      hardCompleted: state.stats.hardCompleted + (task.difficulty === "hard" ? 1 : 0),
    },
    tasks: state.tasks.map((t) =>
      t.id === id
        ? { ...t, completed: true, completedAt: stamp, xpAwarded: awarded, updatedAt: stamp }
        : t,
    ),
  };

  const { state: withAchievements, unlocked } = unlockAchievements(next, now);
  return { state: withAchievements, awarded, leveledUp: level > levelBefore, level, unlocked };
}

export function achievementProgress(state) {
  return ACHIEVEMENTS.map((a) => {
    const value = Math.min(a.metric(state), a.target);
    const unlockedAt = state.achievements[a.id] ?? null;
    return { ...a, value, unlocked: Boolean(unlockedAt), unlockedAt };
  });
}

/* ---------- Reminders ---------- */

/** Reminders that have not been shown yet for each task. */
export function collectReminders(state, now = Date.now()) {
  const out = [];
  for (const task of state.tasks) {
    if (task.completed) continue;
    const seen = state.notified[task.id] ?? [];
    const status = taskStatus(task, now);
    if (status === "overdue") {
      if (!seen.includes("overdue")) out.push({ task, kind: "overdue" });
    } else if (isDueSoon(task, now) && !seen.includes("soon")) {
      out.push({ task, kind: "soon" });
    }
  }
  return out;
}

export function markNotified(state, reminders) {
  if (!reminders.length) return state;
  const notified = { ...state.notified };
  for (const { task, kind } of reminders) {
    const seen = new Set(notified[task.id] ?? []);
    seen.add(kind);
    if (kind === "overdue") seen.add("soon");
    notified[task.id] = [...seen];
  }
  return { ...state, notified };
}

/** Tasks that currently need attention (overdue first, then due soon). */
export function activeAlerts(state, now = Date.now()) {
  const overdue = state.tasks
    .filter((t) => taskStatus(t, now) === "overdue")
    .sort((a, b) => dueTime(a) - dueTime(b))
    .map((task) => ({ task, kind: "overdue" }));
  const soon = state.tasks
    .filter((t) => taskStatus(t, now) === "pending" && isDueSoon(t, now))
    .sort((a, b) => dueTime(a) - dueTime(b))
    .map((task) => ({ task, kind: "soon" }));
  return [...overdue, ...soon];
}

/* ---------- Statistics ---------- */

export function computeStats(state, now = Date.now()) {
  const counts = { total: state.tasks.length, pending: 0, completed: 0, overdue: 0, dueSoon: 0 };
  const xpByDifficulty = { easy: 0, medium: 0, hard: 0 };
  const doneByDifficulty = { easy: 0, medium: 0, hard: 0 };
  let onTime = 0;

  for (const task of state.tasks) {
    const status = taskStatus(task, now);
    counts[status] += 1;
    if (isDueSoon(task, now)) counts.dueSoon += 1;
    if (task.completed) {
      xpByDifficulty[task.difficulty] += task.xpAwarded;
      doneByDifficulty[task.difficulty] += 1;
      if (task.completedAt && new Date(task.completedAt).getTime() <= dueTime(task)) onTime += 1;
    }
  }

  const completionRate = counts.total ? Math.round((counts.completed / counts.total) * 100) : 0;
  const onTimeRate = counts.completed ? Math.round((onTime / counts.completed) * 100) : 0;

  return { ...counts, xpByDifficulty, doneByDifficulty, onTime, completionRate, onTimeRate };
}

/** Completed-task counts for the last `days` days (oldest first). */
export function completionsByDay(state, days = 7, now = Date.now()) {
  const result = [];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const start = new Date(today);
    start.setDate(today.getDate() - i);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    const count = state.tasks.filter((t) => {
      if (!t.completedAt) return false;
      const c = new Date(t.completedAt).getTime();
      return c >= start.getTime() && c < end.getTime();
    }).length;
    result.push({ date: start, count });
  }
  return result;
}
