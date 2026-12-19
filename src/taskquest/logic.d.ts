export type Difficulty = "easy" | "medium" | "hard";
export type TaskStatus = "pending" | "completed" | "overdue";

export interface Task {
  id: string;
  title: string;
  description: string;
  due: string;
  difficulty: Difficulty;
  completed: boolean;
  completedAt: string | null;
  xpAwarded: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuestState {
  version: number;
  name: string;
  tasks: Task[];
  xp: number;
  level: number;
  stats: { completed: number; hardCompleted: number };
  achievements: Record<string, string>;
  notified: Record<string, string[]>;
  mysteryQuestId: string | null;
}

export interface TaskInput {
  title: string;
  description?: string;
  due: string;
  difficulty: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  unit: string;
  metric: (state: QuestState) => number;
}

export interface LevelInfo {
  xp: number;
  level: number;
  current: number;
  required: number;
  remaining: number;
  percent: number;
  nextLevelAt: number;
}

export interface CompleteResult {
  state: QuestState;
  awarded: number;
  leveledUp: boolean;
  level: number;
  unlocked: Achievement[];
}

export interface Reminder {
  task: Task;
  kind: "soon" | "overdue";
}

export const XP_REWARDS: Readonly<Record<Difficulty, number>>;
export const DIFFICULTIES: readonly Difficulty[];
export const XP_PER_LEVEL: number;
export const DUE_SOON_MS: number;
export const ACHIEVEMENTS: readonly Achievement[];

export function xpForDifficulty(difficulty: string): number;
export function levelFromXp(xp: number): number;
export function levelInfo(xp: number): LevelInfo;
export function dueTime(task: Pick<Task, "due">): number;
export function taskStatus(task: Task, now?: number): TaskStatus;
export function isDueSoon(task: Task, now?: number): boolean;
export function filterTasks(tasks: Task[], filter: string, now?: number): Task[];
export function validateTaskInput(
  input: TaskInput,
  options?: { now?: number; isNew?: boolean },
): Partial<Record<"title" | "description" | "due" | "difficulty", string>>;
export function createTask(input: TaskInput, now?: number, id?: string): Task;
export function createInitialState(): QuestState;
export function addTask(state: QuestState, task: Task): QuestState;
export function editTask(state: QuestState, id: string, input: TaskInput, now?: number): QuestState;
export function removeTask(state: QuestState, id: string): QuestState;
export function mysteryEligibleTasks(tasks: Task[]): Task[];
export function pickMysteryTask(
  tasks: Task[],
  previousId?: string | null,
  random?: () => number,
): Task | null;
export function acceptMysteryQuest(state: QuestState, id: string): QuestState;
export function clearMysteryQuest(state: QuestState): QuestState;
export function unlockAchievements(
  state: QuestState,
  now?: number,
): { state: QuestState; unlocked: Achievement[] };
export function completeTask(state: QuestState, id: string, now?: number): CompleteResult;
export function achievementProgress(
  state: QuestState,
): Array<Achievement & { value: number; unlocked: boolean; unlockedAt: string | null }>;
export function collectReminders(state: QuestState, now?: number): Reminder[];
export function markNotified(state: QuestState, reminders: Reminder[]): QuestState;
export function activeAlerts(state: QuestState, now?: number): Reminder[];
export function computeStats(state: QuestState, now?: number): Record<string, unknown>;
export function completionsByDay(
  state: QuestState,
  days?: number,
  now?: number,
): Array<{ date: Date; count: number }>;
