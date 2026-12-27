import { THEMES, type Theme } from "../../config/themes";
import { hash } from "./random";

export type OpenTheme<T> = Theme & { set: T[] };
export type Bank<T> = {
  /** Dealt out five a day. */
  daily: T[];
  /** The same small set for everyone, however often the quick modes, duels and drawing rooms are played. */
  arcade: T[];
  themes: OpenTheme<T>[];
  /** Never shown to anyone. These come in when the bank grows. */
  held: T[];
};

/** Shares of the goals that are not in a theme, in hundredths. */
const HELD = 12;
const ARCADE = 26;
export const THEME_SIZE = { min: 3, max: 5 };

/**
 * Splits the goals so that no way of playing, or mix of them, ever reaches all of them.
 * Where a goal goes depends only on its own id, so adding new goals does not move the old ones.
 */
export function splitBank<T extends { id: string }>(goals: T[], themes: Theme[] = THEMES): Bank<T> {
  const open = themes
    .map((t) => ({ ...t, set: t.goals.map((id) => goals.find((g) => g.id === id)).filter((g) => g !== undefined) }))
    .filter((t) => t.set.length >= THEME_SIZE.min);
  const taken = new Set(open.flatMap((t) => t.goals));
  const bank: Bank<T> = { daily: [], arcade: [], themes: open, held: [] };
  for (const g of goals) {
    if (taken.has(g.id)) continue;
    const place = hash(`place ${g.id}`) % 100;
    bank[place < HELD ? "held" : place < HELD + ARCADE ? "arcade" : "daily"].push(g);
  }
  return bank;
}
