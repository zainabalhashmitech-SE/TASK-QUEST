/**
 * TASK QUEST — Focus Mode timing logic.
 * Pure functions make the 25/5-minute timer and daily statistics testable
 * without changing tasks, XP, or achievements.
 */
export const STUDY_MS = 25 * 60 * 1000;
export const BREAK_MS = 5 * 60 * 1000;
export const FOCUS_STORAGE_KEY = "taskquest:focus:v1";

export function focusDayKey(timestamp = Date.now()) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function createFocusState() {
  return {
    mode: "study",
    status: "idle", // idle, running, paused, ready-break, ready-study
    selectedTaskId: null,
    remainingMs: STUDY_MS,
    endsAt: null,
    statsByDay: {},
  };
}

export function focusDuration(mode) {
  return mode === "break" ? BREAK_MS : STUDY_MS;
}

export function normalizeFocusState(raw) {
  const base = createFocusState();
  if (!raw || typeof raw !== "object") return base;
  const mode = raw.mode === "break" ? "break" : "study";
  const allowed = ["idle", "running", "paused", "ready-break", "ready-study"];
  const status = allowed.includes(raw.status) ? raw.status : "idle";
  const remainingMs = Math.max(0, Math.min(focusDuration(mode), Number(raw.remainingMs) || 0));
  const endsAt = Number.isFinite(Number(raw.endsAt)) && Number(raw.endsAt) > 0
    ? Number(raw.endsAt) : null;
  const statsByDay = {};
  if (raw.statsByDay && typeof raw.statsByDay === "object") {
    for (const [key, value] of Object.entries(raw.statsByDay).slice(-60)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !value || typeof value !== "object") continue;
      const sessions = Math.max(0, Math.min(100000, Math.floor(Number(value.sessions) || 0)));
      statsByDay[key] = { sessions, minutes: sessions * 25 };
    }
  }
  return {
    mode,
    status: status === "running" && !endsAt ? "paused" : status,
    selectedTaskId: typeof raw.selectedTaskId === "string" ? raw.selectedTaskId : null,
    remainingMs: status === "idle" ? focusDuration(mode) : remainingMs,
    endsAt: status === "running" ? endsAt : null,
    statsByDay,
  };
}

export function remainingFocusMs(focus, now = Date.now()) {
  if (focus.status === "running" && Number.isFinite(focus.endsAt)) {
    return Math.max(0, focus.endsAt - now);
  }
  return Math.max(0, focus.remainingMs);
}

export function beginFocus(focus, now = Date.now()) {
  if (!["idle", "paused"].includes(focus.status)) return focus;
  if (focus.mode === "study" && !focus.selectedTaskId) return focus;
  const ms = remainingFocusMs(focus, now) || focusDuration(focus.mode);
  return { ...focus, status: "running", remainingMs: ms, endsAt: now + ms };
}

export function pauseFocus(focus, now = Date.now()) {
  if (focus.status !== "running") return focus;
  return { ...focus, status: "paused", remainingMs: remainingFocusMs(focus, now), endsAt: null };
}

export function resetFocus(focus) {
  return { ...focus, status: "idle", remainingMs: focusDuration(focus.mode), endsAt: null };
}

/** Returns { focus, finished: 'study'|'break'|null }. Idempotent after completion. */
export function settleFocus(focus, now = Date.now()) {
  if (focus.status !== "running" || !Number.isFinite(focus.endsAt) || now < focus.endsAt) {
    return { focus, finished: null };
  }
  if (focus.mode === "break") {
    return {
      focus: { ...focus, status: "ready-study", remainingMs: 0, endsAt: null },
      finished: "break",
    };
  }
  const day = focusDayKey(focus.endsAt);
  const previous = focus.statsByDay[day]?.sessions || 0;
  const statsByDay = {
    ...focus.statsByDay,
    [day]: { sessions: previous + 1, minutes: (previous + 1) * 25 },
  };
  return {
    focus: { ...focus, status: "ready-break", remainingMs: 0, endsAt: null, statsByDay },
    finished: "study",
  };
}

export function nextFocusPhase(focus, now = Date.now()) {
  if (focus.status === "ready-break") {
    return { ...focus, mode: "break", status: "running", remainingMs: BREAK_MS, endsAt: now + BREAK_MS };
  }
  if (focus.status === "ready-study" && focus.selectedTaskId) {
    return { ...focus, mode: "study", status: "running", remainingMs: STUDY_MS, endsAt: now + STUDY_MS };
  }
  return focus;
}

export function focusStatsToday(focus, now = Date.now()) {
  return focus.statsByDay[focusDayKey(now)] ?? { sessions: 0, minutes: 0 };
}

/** Keep task IDs in sync; a removed/finished task cannot remain selected. */
export function reconcileFocusTask(focus, tasks, now = Date.now()) {
  if (!focus.selectedTaskId || tasks.some((task) => task.id === focus.selectedTaskId && !task.completed)) {
    return focus;
  }
  const paused = focus.mode === "study" ? pauseFocus(focus, now) : focus;
  return { ...paused, selectedTaskId: null };
}

export function loadFocusState(storage = typeof window !== "undefined" ? window.localStorage : null) {
  try {
    return normalizeFocusState(JSON.parse(storage?.getItem(FOCUS_STORAGE_KEY) || "null"));
  } catch {
    return createFocusState();
  }
}

export function saveFocusState(focus, storage = typeof window !== "undefined" ? window.localStorage : null) {
  try {
    storage?.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
    return Boolean(storage);
  } catch {
    return false;
  }
}
