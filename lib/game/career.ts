import { bootsFor, type Outfit, readOutfit } from "./outfit";

/** What a player has done outside the daily game. */
export type Career = { extra: number; stoppage: number; golden: number; eye: number; next: number; ball: string; trail: string; outfit?: Partial<Outfit> };
export const NEW_CAREER: Career = { extra: 0, stoppage: 0, golden: 0, eye: 0, next: 0, ball: "classic", trail: "sky" };

/** How a ball is made. Each is a real way that match balls have been built. */
export type Build = "strips" | "thirtytwo" | "twelve" | "eight" | "six";
export type Ball = { id: string; name: string; about: string; build: Build; base: string; patch: string; accent?: string; rank: number };
export type Trail = { id: string; name: string; colour: string; rank: number };
export type Kit = { ball: Ball; trail: string; outfit: Outfit; /** The colour of the scorer's boots. */ boots: string };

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

/** Real constructions, our own artwork. Real balls' names and graphics belong to their makers. */
export const BALLS: Ball[] = [
  { id: "classic", name: "Classic", about: "32 stitched panels, the shape everyone draws", build: "thirtytwo", base: "#ffffff", patch: "#1d2230", rank: 0 },
  { id: "leather", name: "Heavy leather", about: "18 laced strips, from before the war", build: "strips", base: "#a8652f", patch: "#8d4f22", rank: 0 },
  { id: "winter", name: "Winter orange", about: "32 panels, easy to find in the snow", build: "thirtytwo", base: "#f07a24", patch: "#1d2230", rank: 1 },
  { id: "claret", name: "Cup final", about: "12 panels with a flash on each", build: "twelve", base: "#f8efd8", patch: "#b5301f", accent: "#f0b32f", rank: 2 },
  { id: "wobble", name: "The Wobbler", about: "8 moulded panels, the kind that swerved in 2010", build: "eight", base: "#fbfaf5", patch: "#2b3a68", accent: "#e67a2c", rank: 3 },
  { id: "mint", name: "Away day", about: "6 swept panels, bonded and not stitched", build: "six", base: "#f4fbf6", patch: "#1b9b74", accent: "#6b3fa0", rank: 4 },
  { id: "midnight", name: "Midnight", about: "8 panels for games under the lights", build: "eight", base: "#232a4d", patch: "#f0b32f", accent: "#7cc4f0", rank: 5 },
  { id: "carnival", name: "Carnival", about: "6 swept panels, as loud as they come", build: "six", base: "#ffe14d", patch: "#e84fa0", accent: "#1fb5b0", rank: 6 },
  { id: "gold", name: "Golden ball", about: "12 panels, for legends", build: "twelve", base: "#f3bd3c", patch: "#8a5a10", accent: "#fff3c2", rank: 7 },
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

/** What the player has chosen, or the starting things where theirs are not unlocked. `all` unlocks everything, for trying things out. */
export function kitFor(career: Career, points: number, all = false): Kit {
  const index = all ? RANKS.length : rankFor(points).index;
  const pick = <T extends { id: string; rank: number }>(list: T[], id: string) => list.find((x) => x.id === id && x.rank <= index) ?? list[0];
  const outfit = readOutfit(career.outfit, index);
  return { ball: pick(BALLS, career.ball), trail: pick(TRAILS, career.trail).colour, outfit, boots: bootsFor(outfit).upper };
}
