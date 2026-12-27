import { describe, expect, it } from "vitest";
import { THEMES } from "../config/themes";
import { compileGoal } from "../lib/engine/compile";
import { splitBank, THEME_SIZE } from "../lib/game/bank";
import { TOP_VALUE, valueAt, zoneOf, zonePoints } from "../lib/game/five";
import { type Aim, onGoalLine, type Outcome, penaltyClip, readSwipe, type Shot, SHOT_LENGTH, takeShot } from "../lib/game/shootout";
import { GOALS_A_DAY } from "../lib/game/schedule";
import { loadGoals } from "../lib/goals/load";

const goals = loadGoals();
const bank = splitBank(goals);

describe("the goal bank", () => {
  it("puts every goal in exactly one place", () => {
    const ids = [...bank.daily, ...bank.arcade, ...bank.held, ...bank.themes.flatMap((t) => t.set)].map((g) => g.id);
    expect(ids).toHaveLength(goals.length);
    expect(new Set(ids).size).toBe(goals.length);
  });
  it("always holds some back, and keeps enough for each way to play", () => {
    expect(bank.held.length).toBeGreaterThanOrEqual(5);
    expect(bank.arcade.length).toBeGreaterThanOrEqual(15);
    expect(bank.arcade.length).toBeLessThan(goals.length / 3);
    expect(bank.daily.length).toBeGreaterThanOrEqual(GOALS_A_DAY * 8);
  });
  it("has every theme's goals, three to five of them", () => {
    expect(bank.themes).toHaveLength(THEMES.length);
    for (const t of bank.themes) {
      expect(t.set.map((g) => g.id)).toEqual(t.goals);
      expect(t.set.length).toBeGreaterThanOrEqual(THEME_SIZE.min);
      expect(t.set.length).toBeLessThanOrEqual(THEME_SIZE.max);
    }
  });
  it("does not move old goals when new ones are added", () => {
    const fewer = splitBank(goals.filter((g, i) => i % 3 || bank.themes.some((t) => t.set.includes(g))));
    for (const g of fewer.arcade) expect(bank.arcade).toContain(g);
    for (const g of fewer.held) expect(bank.held).toContain(g);
  });
});

describe("quick eye and what happens next", () => {
  it("starts at the top and is worth one point by the time it is in", () => {
    expect([valueAt(2, 2, 6), valueAt(4, 2, 6), valueAt(6, 2, 6), valueAt(9, 2, 6)]).toEqual([TOP_VALUE, 5, 1, 1]);
  });
  it("finds the part of the goal", () => {
    expect(zoneOf({ x: 30.6, z: 2 })).toBe(0);
    expect(zoneOf({ x: 34, z: 0.2 })).toBe(4);
    expect(zoneOf({ x: 37.4, z: 0.1 })).toBe(5);
    expect([zonePoints(0, 0), zonePoints(3, 0), zonePoints(1, 0)]).toEqual([3, 1, 0]);
  });
  it("does not have one answer for everything", () => {
    const seen = goals.map((g) => compileGoal(g)).map((c) => zoneOf(c.ball(c.goalTime)));
    for (let z = 0; z < 6; z++) expect(seen.filter((s) => s === z).length / seen.length).toBeLessThan(0.5);
    expect(new Set(seen).size).toBe(6);
  });
});

describe("the penalty", () => {
  const luck = (n: number) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const aim = (x: number, height: number, pace = 0.6, curve = 0): Aim => ({ x, height, pace, curve });
  it("reads where a shot misses", () => {
    expect(takeShot(aim(34, 3)).outcome).toBe("over");
    expect(takeShot(aim(39, 1)).outcome).toBe("wide");
    expect(takeShot(aim(30.34, 1)).outcome).toBe("post");
  });
  it("rewards the corners and never makes it certain down the middle", () => {
    const random = luck(7);
    const rate = (a: Aim) => Array.from({ length: 800 }, () => takeShot(a, random)).filter((s) => s.outcome === "goal").length / 800;
    expect(rate(aim(31, 0.4, 0.8))).toBeGreaterThan(rate(aim(32.6, 0.6, 0.3)) + 0.1);
    expect(rate(aim(32.6, 0.6, 0.3))).toBeGreaterThan(0.3);
    expect(rate(aim(34, 0.6))).toBeLessThan(0.85);
  });
  it("plays every ending, and only a goal ends up in the net", () => {
    const shots: Record<Outcome, Shot> = {
      goal: { ...aim(31.2, 1.6, 0.8, 0.8), outcome: "goal", dive: 36 },
      saved: { ...aim(32.4, 0.6), outcome: "saved", dive: 32.2 },
      over: { ...aim(35, 3.4), outcome: "over", dive: 36 },
      wide: { ...aim(39, 1), outcome: "wide", dive: 34 },
      post: { ...aim(30.34, 1), outcome: "post", dive: 32 },
    };
    for (const [outcome, shot] of Object.entries(shots)) {
      const c = compileGoal(penaltyClip(shot));
      let inside = false;
      let far = 0;
      let last = c.ball(0);
      for (let t = 0; t <= SHOT_LENGTH; t += 1 / 60) {
        const b = c.ball(t);
        inside ||= b.y < -0.1 && b.y > -2 && b.x > 30.34 && b.x < 37.66 && b.z < 2.44;
        far = Math.max(far, Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z));
        last = b;
      }
      expect(inside, outcome).toBe(outcome === "goal");
      expect(far, `${outcome} jumps`).toBeLessThan(1.1);
    }
    expect(() => compileGoal(penaltyClip())).not.toThrow();
  });
  it("lands where the finger lets go, on a phone and a laptop", () => {
    for (const aspect of [0.46, 1.6]) {
      const low = onGoalLine(0, -0.1, aspect);
      const high = onGoalLine(0, 0.1, aspect);
      expect(low.x).toBeCloseTo(34);
      expect(high.height).toBeGreaterThan(low.height);
      expect(onGoalLine(0.2, 0, aspect).x).toBeGreaterThan(34);
      // The middle of the picture is what the camera looks at.
      expect(onGoalLine(0, 0, aspect).height).toBeCloseTo(1.7);
    }
    const bent = [{ x: 200, y: 700, t: 0 }, { x: 260, y: 550, t: 80 }, { x: 200, y: 400, t: 160 }];
    expect(readSwipe(bent, 400, 800).curve).toBeGreaterThan(0.3);
    expect(readSwipe(bent, 400, 800).pace).toBeGreaterThan(0.5);
    expect(readSwipe([bent[2]], 400, 800)).toMatchObject({ curve: 0, pace: 0.5 });
  });
});
