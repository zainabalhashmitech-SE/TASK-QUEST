/**
 * TASK QUEST — localStorage persistence.
 * Tasks, XP, level, achievements and reminder history are saved together in
 * one record, so a completed task and its XP can never get out of sync.
 */
import { DIFFICULTIES, createInitialState, levelFromXp } from "./logic.js";

export const STORAGE_KEY = "taskquest:v1";

function getStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function normalizeTask(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string" || typeof raw.title !== "string" || !raw.title.trim()) return null;
  const difficulty = DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : "easy";
  const completed = Boolean(raw.completed);
  return {
    id: raw.id,
    title: raw.title,
    description: typeof raw.description === "string" ? raw.description : "",
    due: typeof raw.due === "string" ? raw.due : "",
    difficulty,
    completed,
    completedAt: completed && typeof raw.completedAt === "string" ? raw.completedAt : null,
    xpAwarded: Math.max(0, Number(raw.xpAwarded) || 0),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
  };
}

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== "object") return base;

  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTask).filter(Boolean) : [];
  const xp = Math.max(0, Math.floor(Number(raw.xp) || 0));
  const completedNow = tasks.filter((t) => t.completed).length;
  const hardNow = tasks.filter((t) => t.completed && t.difficulty === "hard").length;
  const stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};

  return {
    ...base,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 40) : base.name,
    tasks,
    xp,
    level: levelFromXp(xp),
    stats: {
      completed: Math.max(completedNow, Number(stats.completed) || 0),
      hardCompleted: Math.max(hardNow, Number(stats.hardCompleted) || 0),
    },
    achievements:
      raw.achievements && typeof raw.achievements === "object" ? { ...raw.achievements } : {},
    notified: raw.notified && typeof raw.notified === "object" ? { ...raw.notified } : {},
    // Backwards-compatible with existing taskquest:v1 saves. An invalid ID is cleared.
    mysteryQuestId:
      typeof raw.mysteryQuestId === "string" &&
      tasks.some((task) => task.id === raw.mysteryQuestId && !task.completed)
        ? raw.mysteryQuestId
        : null,
  };
}

export function loadState(storage = getStorage()) {
  if (!storage) return createInitialState();
  try {
    const text = storage.getItem(STORAGE_KEY);
    return text ? normalizeState(JSON.parse(text)) : createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveState(state, storage = getStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
