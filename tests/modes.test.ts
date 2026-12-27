import { describe, expect, it } from "vitest";
import { compileGoal } from "../lib/engine/compile";
import { BALLS, kitFor, NEW_CAREER, RANKS, rankFor, TRAILS } from "../lib/game/career";
import { goalCode, makeCode, readCode } from "../lib/game/challenge";
import { buildEdit, editAt, finisher } from "../lib/game/edit";
import { isCorrect } from "../lib/game/match";
import { TUNES } from "../lib/game/music";
import { OPTIONS, options, THEME_MIN, THEMES } from "../lib/game/quick";
import { loadGoals } from "../lib/goals/load";

const goals = loadGoals();
const moments = goals.map((g) => ({ id: g.id, strikeTime: g.strikeTime, goalTime: compileGoal(g).goalTime, duration: g.duration }));

describe("highlight replay", () => {
  for (const tune of TUNES)
    for (const big of [true, false])
      it(`lines up with ${tune.id}, ${big ? "first try" : "with clues"}`, () => {
        for (const m of moments) {
          const e = buildEdit(m, tune, big);
          const onBeat = (t: number) => expect(Math.abs(t / e.beat - Math.round(t / e.beat)), m.id).toBeLessThan(1e-6);
          [e.drop, e.land, e.name, e.year, e.points, e.length].forEach(onBeat);
          expect(editAt(e, e.drop).t, m.id).toBeCloseTo(m.strikeTime, 5);
          expect(editAt(e, e.land).t, m.id).toBeCloseTo(m.goalTime, 5);
          expect(e.length, m.id).toBeGreaterThanOrEqual(6 - 1e-9);
          expect(e.length, m.id).toBeLessThanOrEqual(10);
          let last = 0;
          for (let s = 0; s <= e.length; s += 0.05) {
            const { t } = editAt(e, s);
            expect(t, m.id).toBeGreaterThanOrEqual(last - 1e-9);
            expect(t, m.id).toBeLessThanOrEqual(m.duration);
            last = t;
          }
        }
      });
  it("knows who scores in every goal", () => {
    for (const g of goals) expect(g.players.some((p) => p.id === finisher(g) && p.side === "attack"), g.id).toBe(true);
  });
});

describe("four names", () => {
  it("always has the scorer once and three others", () => {
    for (const g of goals)
      for (let i = 0; i < 20; i++) {
        const names = options(g, goals);
        expect(new Set(names).size).toBe(OPTIONS);
        expect(names.filter((n) => isCorrect(n, g.acceptedAnswers)), g.id).toEqual([g.scorer]);
      }
  });
  it("has goals for the main themes", () => {
    for (const id of ["all", "world-cup", "champions", "solo"]) expect(goals.filter(THEMES.find((t) => t.id === id)!.test).length).toBeGreaterThanOrEqual(THEME_MIN);
  });
});

describe("challenge codes", () => {
  const five = goals.slice(3, 8);
  const code = makeCode(five.map((g) => g.id), 19);
  it("comes back as the same goals and score, even inside a message or link", () => {
    for (const text of [code, code.toLowerCase(), `I got 19/25. Beat that.\nhttps://example.com/?c=${code}`]) expect(readCode(text, goals)).toEqual({ goals: five, score: 19 });
  });
  it("turns down typing mistakes and goals that are not here", () => {
    expect(readCode((code[0] === "A" ? "B" : "A") + code.slice(1), goals)).toBeUndefined();
    expect(readCode(code, goals.slice(4))).toBeUndefined();
    expect(readCode("", goals)).toBeUndefined();
  });
  it("gives every goal its own code", () => expect(new Set(goals.map((g) => goalCode(g.id))).size).toBe(goals.length));
});

describe("career", () => {
  it("moves up a rank exactly on the points for it", () => {
    RANKS.forEach((r, i) => {
      expect(rankFor(r.from).index).toBe(i);
      if (i) expect(rankFor(r.from - 1).index).toBe(i - 1);
    });
    expect(rankFor(9999).next).toBeUndefined();
  });
  it("only hands out what is unlocked", () => {
    const greedy = { ...NEW_CAREER, ball: "gold", trail: "gold" };
    expect(kitFor(greedy, 0)).toMatchObject({ ball: BALLS[0], trail: TRAILS[0].colour });
    expect(kitFor(greedy, 480).ball.base).toBe(BALLS.at(-1)!.base);
  });
});
