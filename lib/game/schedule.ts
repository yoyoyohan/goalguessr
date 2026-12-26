export const GOALS_A_DAY = 5;

/** Whole days since 1 January 2000, for a date written as YYYY-MM-DD. */
export const dayNumber = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(2000, 0, 1)) / 86_400_000);

/**
 * Deals the goals out five a day and only starts again once every full hand has
 * been used. Each day runs from easiest to hardest.
 */
export function goalsFor<T extends { id: string; difficulty: number }>(goals: T[], date: string): T[] {
  const hands = Math.max(Math.floor(goals.length / GOALS_A_DAY), 1);
  // Spread each difficulty across the days, in an order that has nothing to do with the names.
  const order = [...goals].sort((a, b) => a.difficulty - b.difficulty || shuffle(a.id) - shuffle(b.id));
  const hand = dayNumber(date) % hands;
  return order.filter((_, i) => i % hands === hand).slice(0, GOALS_A_DAY);
}

function shuffle(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
