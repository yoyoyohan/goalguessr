import { type Career, NEW_CAREER } from "@/lib/game/career";
import type { Round } from "@/lib/game/score";

/** `ids` are the goals that were played. `late` marks a past day that was caught up on, which does not count towards the streak. */
export type Day = { date: string; rounds: Round[]; ids?: string[]; late?: boolean; /** Wrong guesses so far on the goal being played now. */ misses?: number };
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
  const played = new Set(days.filter((d) => !d.late).map((d) => d.date));
  let n = 0;
  const start = played.has(localDate()) ? 0 : 1;
  while (played.has(localDate(start + n))) n++;
  return n;
}

/** A goal the player has solved, with the fewest misses it took. */
export type Sticker = { id: string; misses: number };
const ALBUM = "goal-game-album";
let album: Sticker[] = [];

export function loadAlbum(): Sticker[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(ALBUM) ?? "[]");
    return Array.isArray(saved) ? (saved as Sticker[]) : album;
  } catch {
    return album;
  }
}

export function saveSticker(sticker: Sticker): Sticker[] {
  const old = loadAlbum();
  const best = Math.min(sticker.misses, old.find((s) => s.id === sticker.id)?.misses ?? Infinity);
  album = [...old.filter((s) => s.id !== sticker.id), { id: sticker.id, misses: best }];
  try {
    localStorage.setItem(ALBUM, JSON.stringify(album));
  } catch {
    // Storage is blocked. The copy in memory still works.
  }
  return album;
}

const TODAY = "goal-game-today";

/** Goals already played today, so closing the page doesn't lose them. */
export function loadProgress(): Day | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(TODAY) ?? "null") as Day | null;
    return saved?.date === localDate() && Array.isArray(saved.rounds) ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function saveProgress(day: Day) {
  try {
    localStorage.setItem(TODAY, JSON.stringify(day));
  } catch {
    // Storage is blocked. The page keeps today's goals until it closes.
  }
}

const CAREER = "goal-game-career";
let career = NEW_CAREER;

export function loadCareer(): Career {
  try {
    const saved = JSON.parse(localStorage.getItem(CAREER) ?? "null") as Partial<Career> | null;
    return saved && typeof saved === "object" ? { ...NEW_CAREER, ...saved } : career;
  } catch {
    return career;
  }
}

export function saveCareer(next: Career): Career {
  career = next;
  try {
    localStorage.setItem(CAREER, JSON.stringify(next));
  } catch {
    // Storage is blocked. The copy in memory still works.
  }
  return next;
}

const TIME = "goal-game-time";

export function loadNight(): boolean {
  try {
    return localStorage.getItem(TIME) === "night";
  } catch {
    return false;
  }
}

export function saveNight(night: boolean) {
  try {
    localStorage.setItem(TIME, night ? "night" : "day");
  } catch {
    // Storage is blocked. It lasts until the page closes.
  }
}

const NAME = "goal-game-name";
/** The name last used in a drawing room. */
export function loadName(): string {
  try {
    return localStorage.getItem(NAME) ?? "";
  } catch {
    return "";
  }
}
export function saveName(name: string) {
  try {
    localStorage.setItem(NAME, name);
  } catch {
    // Storage is blocked. It is asked for again next time.
  }
}

/** A theme being played or already played, by the theme's id. Each can only be played once. */
export type Played = { ids: string[]; rounds: Round[]; misses?: number };
const THEMES = "goal-game-themes";
let themes: Record<string, Played> = {};
export function loadThemes(): Record<string, Played> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(THEMES) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Record<string, Played>) : themes;
  } catch {
    return themes;
  }
}
export function saveTheme(id: string, played: Played): Record<string, Played> {
  themes = { ...loadThemes(), [id]: played };
  try {
    localStorage.setItem(THEMES, JSON.stringify(themes));
  } catch {
    // Storage is blocked. The copy in memory still works.
  }
  return themes;
}
