import { describe, expect, it } from "vitest";
import { badges } from "../lib/game/badges";
import { cluesFor } from "../lib/game/clues";
import { GOALS_A_DAY, goalsFor } from "../lib/game/schedule";
import { MAX_GUESSES } from "../lib/game/score";
import { loadGoals } from "../lib/goals/load";

const goals = loadGoals();

describe("clues", () => {
  it("has one for every miss before the last", () => {
    for (const g of goals) expect(cluesFor(g), g.id).toHaveLength(MAX_GUESSES - 1);
  });
  it("replays the celebration when the goal has one", () => {
    const g = goals.find((x) => x.celebration)!;
    expect(cluesFor(g)[0].replay).toBe(true);
    expect(cluesFor({ ...g, celebration: undefined }).some((c) => c.replay)).toBe(false);
  });
  it("never writes the scorer's name on a card", () => {
    for (const g of goals) for (const c of cluesFor(g)) expect(c.value).not.toContain(g.scorer);
  });
});

describe("daily goals", () => {
  const some = Array.from({ length: 33 }, (_, i) => ({ id: `g${i}`, difficulty: 1 + (i % 5) }));
  it("is the same for everyone on a date, easiest first", () => {
    const day = goalsFor(some, "2026-12-26");
    expect(day).toEqual(goalsFor([...some].reverse(), "2026-12-26"));
    expect(day).toHaveLength(GOALS_A_DAY);
    expect(day.map((g) => g.difficulty)).toEqual(day.map((g) => g.difficulty).sort());
  });
  it("does not repeat a goal until all the days are used", () => {
    const seen = [26, 27, 28, 29, 30, 31].flatMap((d) => goalsFor(some, `2026-12-${d}`).map((g) => g.id));
    expect(new Set(seen).size).toBe(30);
  });
});

describe("badges", () => {
  const won = (...args: Parameters<typeof badges>) => badges(...args).filter((b) => b.won).map((b) => b.id);
  it("starts with none", () => expect(won([], 0, 0)).toEqual([]));
  it("gives the right ones", () => {
    const perfect = { rounds: Array(5).fill({ solved: true, misses: 0 }) };
    expect(won([perfect], 5, 1)).toEqual(["debut", "eye", "clean", "hat", "perfect"]);
    expect(won([{ rounds: [{ solved: true, misses: 4 }, { solved: false, misses: 5 }] }], 10, 3)).toEqual(["debut", "late", "form", "ten"]);
  });
});
