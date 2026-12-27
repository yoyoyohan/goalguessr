/** What a player has done outside the daily game. */
export type Career = { extra: number; stoppage: number; golden: number; ball: string; trail: string };
export const NEW_CAREER: Career = { extra: 0, stoppage: 0, golden: 0, ball: "classic", trail: "sky" };

export type Ball = { id: string; name: string; base: string; patch: string; rank: number };
export type Trail = { id: string; name: string; colour: string; rank: number };
export type Kit = { ball: Pick<Ball, "base" | "patch">; trail: string };

/** Every point from every mode counts towards the next rank. */
export const RANKS = [
  { name: "Sunday league", from: 0 },
  { name: "Trialist", from: 15 },
  { name: "Academy", from: 40 },
  { name: "First team", from: 80 },
  { name: "Captain", from: 140 },
  { name: "International", from: 220 },
  { name: "World class", from: 330 },
  { name: "Legend", from: 480 },
];

export const BALLS: Ball[] = [
  { id: "classic", name: "Classic", base: "#ffffff", patch: "#1d2230", rank: 0 },
  { id: "winter", name: "Winter orange", base: "#f07a24", patch: "#1d2230", rank: 1 },
  { id: "claret", name: "Cup final", base: "#f8efd8", patch: "#b5301f", rank: 2 },
  { id: "mint", name: "Away day", base: "#bfe8cf", patch: "#0c3a29", rank: 4 },
  { id: "midnight", name: "Midnight", base: "#232a4d", patch: "#f0b32f", rank: 5 },
  { id: "gold", name: "Golden ball", base: "#f3bd3c", patch: "#8a5a10", rank: 7 },
];

export const TRAILS: Trail[] = [
  { id: "sky", name: "Sky", colour: "#a9e2ff", rank: 0 },
  { id: "chalk", name: "Chalk", colour: "#fffaf0", rank: 1 },
  { id: "flare", name: "Flare", colour: "#ff8a4c", rank: 3 },
  { id: "lime", name: "Lime", colour: "#c8f56a", rank: 4 },
  { id: "gold", name: "Gold", colour: "#ffd24d", rank: 6 },
];

export function rankFor(points: number) {
  const index = RANKS.findLastIndex((r) => points >= r.from);
  const next = RANKS[index + 1];
  const { from, name } = RANKS[index];
  return { index, name, next, left: next ? next.from - points : 0, progress: next ? (points - from) / (next.from - from) : 1 };
}

/** The chosen ball and trail, or the starting ones if they are not unlocked. */
export function kitFor(career: Career, points: number): Kit {
  const { index } = rankFor(points);
  const pick = <T extends { id: string; rank: number }>(list: T[], id: string) => list.find((x) => x.id === id && x.rank <= index) ?? list[0];
  return { ball: pick(BALLS, career.ball), trail: pick(TRAILS, career.trail).colour };
}
