import type { Round } from "@/lib/game/score";

export type Day = { date: string; rounds: Round[] };
const KEY = "goal-game-days";
/** Used when the browser blocks storage. It lasts until the page is closed. */
let memory: Day[] = [];

export function loadDays(): Day[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Day[]) : memory;
  } catch {
    return memory;
  }
}

/** Keeps the first result of each day. Playing again does not change it. */
export function saveDay(day: Day): Day[] {
  const days = loadDays();
  if (!days.some((d) => d.date === day.date)) days.push(day);
  memory = days;
  try {
    localStorage.setItem(KEY, JSON.stringify(days));
  } catch {
    // Storage is blocked. The copy in memory still works.
  }
  return days;
}

export function localDate(back = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Days in a row, ending today or yesterday. */
export function streak(days: Day[]): number {
  const played = new Set(days.map((d) => d.date));
  let n = 0;
  const start = played.has(localDate()) ? 0 : 1;
  while (played.has(localDate(start + n))) n++;
  return n;
}
