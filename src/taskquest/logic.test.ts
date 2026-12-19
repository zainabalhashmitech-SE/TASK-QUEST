import { describe, expect, it } from "vitest";

import {
  acceptMysteryQuest,
  addTask,
  collectReminders,
  clearMysteryQuest,
  completeTask,
  createInitialState,
  createTask,
  filterTasks,
  levelInfo,
  mysteryEligibleTasks,
  pickMysteryTask,
  removeTask,
  editTask,
  markNotified,
  taskStatus,
  validateTaskInput,
  type Difficulty,
  type QuestState,
} from "./logic.js";
import { loadState, saveState } from "./storage.js";

const NOW = new Date("2026-11-22T12:00:00").getTime();
const HOUR = 60 * 60 * 1000;

function local(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function withTask(state: QuestState, id: string, difficulty: Difficulty, dueOffsetMs = 48 * HOUR) {
  const task = createTask({ title: `Task ${id}`, due: local(NOW + dueOffsetMs), difficulty }, NOW, id);
  return addTask(state, task);
}

function completeMany(count: number, difficulty: Difficulty) {
  let state = createInitialState();
  for (let i = 0; i < count; i += 1) state = withTask(state, `t${i}`, difficulty);
  for (let i = 0; i < count; i += 1) state = completeTask(state, `t${i}`, NOW).state;
  return state;
}

describe("XP rewards", () => {
  it("awards 10 XP for an Easy task", () => {
    const r = completeTask(withTask(createInitialState(), "a", "easy"), "a", NOW);
    expect(r.awarded).toBe(10);
    expect(r.state.xp).toBe(10);
  });

  it("awards 20 XP for a Medium task", () => {
    expect(completeTask(withTask(createInitialState(), "a", "medium"), "a", NOW).state.xp).toBe(20);
  });

  it("awards 30 XP for a Hard task", () => {
    expect(completeTask(withTask(createInitialState(), "a", "hard"), "a", NOW).state.xp).toBe(30);
  });

  it("awards XP only once per task, even when completed repeatedly", () => {
    const first = completeTask(withTask(createInitialState(), "a", "hard"), "a", NOW);
    const second = completeTask(first.state, "a", NOW);
    expect(second.awarded).toBe(0);
    expect(second.state.xp).toBe(30);
  });

  it("does not duplicate XP after saving and reloading", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as unknown as Storage;
    const done = completeTask(withTask(createInitialState(), "a", "medium"), "a", NOW).state;
    saveState(done, storage);
    const reloaded = loadState(storage);
    expect(reloaded.xp).toBe(20);
    expect(completeTask(reloaded, "a", NOW).state.xp).toBe(20);
  });
});

describe("Levels", () => {
  it("starts at Level 1", () => {
    expect(levelInfo(0).level).toBe(1);
  });

  it("goes up one level every 50 XP", () => {
    expect(levelInfo(49).level).toBe(1);
    expect(levelInfo(50).level).toBe(2);
    expect(levelInfo(200).level).toBe(5);
  });

  it("reports XP needed for the next level", () => {
    expect(levelInfo(70).remaining).toBe(30);
    expect(levelInfo(70).percent).toBe(40);
  });

  it("flags a level-up when XP crosses 50", () => {
    let state = completeMany(2, "medium"); // 40 XP
    state = withTask(state, "x", "easy");
    const r = completeTask(state, "x", NOW);
    expect(r.state.xp).toBe(50);
    expect(r.leveledUp).toBe(true);
    expect(r.level).toBe(2);
  });
});

describe("Achievements", () => {
  it("unlocks First Step after the first completed task", () => {
    const r = completeTask(withTask(createInitialState(), "a", "easy"), "a", NOW);
    expect(r.unlocked.map((a) => a.id)).toContain("first-step");
  });

  it("unlocks Productive Student after five completed tasks", () => {
    expect(completeMany(4, "easy").achievements["productive-student"]).toBeUndefined();
    expect(completeMany(5, "easy").achievements["productive-student"]).toBeDefined();
  });

  it("unlocks Task Master after ten completed tasks", () => {
    expect(completeMany(9, "easy").achievements["task-master"]).toBeUndefined();
    expect(completeMany(10, "easy").achievements["task-master"]).toBeDefined();
  });

  it("unlocks Hard Worker after five Hard tasks", () => {
    expect(completeMany(5, "medium").achievements["hard-worker"]).toBeUndefined();
    expect(completeMany(5, "hard").achievements["hard-worker"]).toBeDefined();
  });

  it("unlocks Level Up when reaching Level 5 (200 XP)", () => {
    expect(completeMany(9, "medium").achievements["level-up"]).toBeUndefined(); // 180 XP
    expect(completeMany(10, "medium").achievements["level-up"]).toBeDefined(); // 200 XP
  });
});

describe("Task validation", () => {
  it("rejects an empty title", () => {
    const e = validateTaskInput({ title: "   ", due: local(NOW + HOUR), difficulty: "easy" }, { now: NOW });
    expect(e.title).toBeDefined();
  });

  it("requires a due date and a difficulty", () => {
    const e = validateTaskInput({ title: "Essay", due: "", difficulty: "" }, { now: NOW });
    expect(e.due).toBeDefined();
    expect(e.difficulty).toBeDefined();
  });
});

describe("Statuses, filters and reminders", () => {
  it("marks a pending task past its deadline as overdue", () => {
    const state = withTask(createInitialState(), "a", "easy", -HOUR);
    expect(taskStatus(state.tasks[0]!, NOW)).toBe("overdue");
  });

  it("filters tasks by pending, completed and overdue", () => {
    let state = createInitialState();
    state = withTask(state, "p", "easy", 5 * HOUR);
    state = withTask(state, "o", "easy", -5 * HOUR);
    state = withTask(state, "c", "easy", 5 * HOUR);
    state = completeTask(state, "c", NOW).state;
    expect(filterTasks(state.tasks, "pending", NOW).map((t) => t.id)).toEqual(["p"]);
    expect(filterTasks(state.tasks, "overdue", NOW).map((t) => t.id)).toEqual(["o"]);
    expect(filterTasks(state.tasks, "completed", NOW).map((t) => t.id)).toEqual(["c"]);
    expect(filterTasks(state.tasks, "all", NOW)).toHaveLength(3);
  });

  it("reminds about a task due within 24 hours only once", () => {
    const state = withTask(createInitialState(), "a", "easy", 3 * HOUR);
    const reminders = collectReminders(state, NOW);
    expect(reminders.map((r) => r.kind)).toEqual(["soon"]);
    expect(collectReminders(markNotified(state, reminders), NOW)).toHaveLength(0);
  });
});


describe("Mystery Quest", () => {
  it("selects only unfinished tasks, including overdue tasks", () => {
    let state = withTask(createInitialState(), "a", "easy");
    state = withTask(state, "b", "medium", -HOUR);
    state = withTask(state, "c", "hard");
    state = completeTask(state, "c", NOW).state;
    const eligible = mysteryEligibleTasks(state.tasks);
    expect(eligible.map((task) => task.id).sort()).toEqual(["a", "b"]);
    expect(pickMysteryTask(state.tasks, "a", () => 0)?.id).toBe("b");
  });

  it("never repeats the previous task when another option exists", () => {
    let state = withTask(createInitialState(), "a", "easy");
    state = withTask(state, "b", "easy");
    for (const roll of [0, 0.5, 0.999]) {
      expect(pickMysteryTask(state.tasks, "a", () => roll)?.id).toBe("b");
    }
    expect(pickMysteryTask([], "a")).toBeNull();
    expect(pickMysteryTask([state.tasks[0]!], "b")?.id).toBe(state.tasks[0]!.id);
  });

  it("acceptance keeps XP and task data unchanged and survives localStorage reload", () => {
    let state = withTask(createInitialState(), "a", "hard");
    state = acceptMysteryQuest(state, "a");
    expect(state.mysteryQuestId).toBe("a");
    expect(state.xp).toBe(0);
    expect(state.tasks[0]!.completed).toBe(false);
    const storage = new Map<string, string>();
    const adapter = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    } as Storage;
    saveState(state, adapter);
    const loaded = loadState(adapter);
    expect(loaded.mysteryQuestId).toBe("a");
    expect(loaded.tasks).toEqual(state.tasks);
    expect(loaded.xp).toBe(0);
  });

  it("completes the original task exactly once, updates rewards and clears the quest", () => {
    const state = acceptMysteryQuest(withTask(createInitialState(), "a", "hard"), "a");
    const first = completeTask(state, "a", NOW);
    expect(first.awarded).toBe(30);
    expect(first.state.xp).toBe(30);
    expect(first.state.stats.completed).toBe(1);
    expect(first.state.achievements["first-step"]).toBeDefined();
    expect(first.state.mysteryQuestId).toBeNull();
    const second = completeTask(first.state, "a", NOW);
    expect(second.awarded).toBe(0);
    expect(second.state.xp).toBe(30);
  });

  it("clears accepted task on deletion, completion elsewhere and rejected selection", () => {
    let state = withTask(createInitialState(), "a", "medium");
    expect(acceptMysteryQuest(state, "missing")).toBe(state);
    state = acceptMysteryQuest(state, "a");
    expect(clearMysteryQuest(state).mysteryQuestId).toBeNull();
    expect(removeTask(state, "a").mysteryQuestId).toBeNull();
    expect(completeTask(state, "a", NOW).state.mysteryQuestId).toBeNull();
  });

  it("shows edited task details without duplicating it", () => {
    let state = acceptMysteryQuest(withTask(createInitialState(), "a", "easy"), "a");
    state = editTask(state, "a", { title: "Updated", description: "New notes", due: local(NOW + HOUR), difficulty: "hard" }, NOW);
    expect(state.mysteryQuestId).toBe("a");
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0]!.title).toBe("Updated");
    expect(state.tasks[0]!.difficulty).toBe("hard");
  });
});
