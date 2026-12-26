import { describe, expect, it } from "vitest";
import { isCorrect, suggest } from "../lib/game/match";
import { PLAYERS } from "../lib/game/players";
import { initials, points, shareText, total } from "../lib/game/score";
import { loadGoals } from "../lib/goals/load";

describe("name matching", () => {
  it("ignores accents, capitals and spare spaces", () => {
    expect(isCorrect(" hakan calhanoglu ", ["Hakan Çalhanoğlu"])).toBe(true);
    expect(isCorrect("SUAREZ", ["Luis Suárez", "Suárez"])).toBe(true);
  });
  it("turns down empty and wrong guesses", () => {
    expect(isCorrect("", ["Pelé"])).toBe(false);
    expect(isCorrect("Pel", ["Pelé"])).toBe(false);
  });
  it("suggests players only after two letters, by any part of the name", () => {
    expect(suggest("m", PLAYERS)).toEqual([]);
    expect(suggest("mess", PLAYERS)).toContain("Lionel Messi");
    expect(suggest("ozi", PLAYERS)).toContain("Mesut Özil");
  });
  it("has hundreds of names, and every scorer is one of them", () => {
    expect(PLAYERS.length).toBeGreaterThan(300);
    for (const g of loadGoals()) expect(PLAYERS.some((p) => isCorrect(p, g.acceptedAnswers)), g.id).toBe(true);
  });
});

describe("scoring", () => {
  it("gives 5 for a first try and one less for each miss", () => {
    expect([0, 1, 2, 3, 4].map((misses) => points({ solved: true, misses }))).toEqual([5, 4, 3, 2, 1]);
    expect(points({ solved: false, misses: 5 })).toBe(0);
  });
  it("shares squares without names", () => {
    const rounds = [{ solved: true, misses: 0 }, { solved: true, misses: 2 }, { solved: false, misses: 5 }];
    expect(total(rounds)).toBe(8);
    expect(shareText("GOAL GAME", 12, rounds, "link")).toBe("GOAL GAME #12  8/15\n🟩 🟨 🟥\nlink");
  });
  it("makes initials", () => expect(initials("Cristiano Ronaldo")).toBe("C. R."));
});
