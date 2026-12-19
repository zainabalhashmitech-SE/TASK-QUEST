import type { QuestState } from "./logic.js";

export const STORAGE_KEY: string;
export function normalizeState(raw: unknown): QuestState;
export function loadState(storage?: Storage | null): QuestState;
export function saveState(state: QuestState, storage?: Storage | null): boolean;
