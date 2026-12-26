import { describe, expect, it } from "vitest";
import { compileGoal } from "../lib/engine/compile";
import { loadGoals } from "../lib/goals/load";

const get = (id: string) => compileGoal(loadGoals().find((g) => g.id === id)!);
type Compiled = ReturnType<typeof compileGoal>;
const at = (c: Compiled, id: string, t: number) => c.players.find((p) => p.data.id === id)!.position(t);
const speedX = (c: Compiled, id: string, t: number) => (at(c, id, t + 0.02).x - at(c, id, t - 0.02).x) / 0.04;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("Maradona 1986", () => {
  const c = get("maradona-1986");

  it("pushes the ball ahead and catches it up between touches", () => {
    const run = c.touches.filter((k) => k.t >= 2.7);
    run.slice(1).forEach((k, i) => {
      const from = run[i].t;
      const dt = k.t - from;
      const early = gap(c.ball(from + dt * 0.1), c.ball(from));
      const late = gap(c.ball(k.t), c.ball(k.t - dt * 0.1));
      expect(early).toBeGreaterThan(late * 1.5);
    });
  });

  // He cuts at 5.25 s past Butcher and at 7.2 s past Fenwick.
  it.each([["butcher", 5.25, 1], ["fenwick", 7.2, -1]] as const)("%s is still going the wrong way 0.2 s after the cut, then chases", (id, cut, wrongWay) => {
    expect(speedX(c, id, cut + 0.2) * wrongWay).toBeGreaterThan(0.3);
    expect(speedX(c, id, cut + 0.9) * wrongWay).toBeLessThan(0);
  });

  it.each([["beardsley", 4], ["reid", 5], ["butcher", 7.65], ["fenwick", 8.7]] as const)("leaves %s behind", (id, t) => {
    expect(at(c, id, t).y).toBeGreaterThan(at(c, "scorer", t).y);
  });
});

describe("Roberto Carlos 1997", () => {
  const c = get("roberto-carlos-1997");

  it("goes round the outside of the wall and bends back in", () => {
    let t = c.goal.strikeTime;
    while (c.ball(t).y > 25.9) t += 0.005;
    expect(c.ball(t).x).toBeGreaterThan(at(c, "wall4", t).x + 0.5);
    expect(c.ball(t).x).toBeGreaterThan(c.ball(c.goal.strikeTime).x + 1);
    expect(c.ball(c.goalTime).x).toBeLessThan(37.66);
  });
});

describe("Bergkamp 1998", () => {
  const c = get("bergkamp-1998");
  const speed = (t: number) => gap(c.ball(t + 0.02), c.ball(t)) / 0.02;

  it("kills the long pass with the first touch", () => {
    expect(speed(4.1)).toBeGreaterThan(15);
    expect(speed(4.3)).toBeLessThan(4);
  });
  it("then cuts inside", () => expect(c.ball(5.5).x).toBeLessThan(c.ball(4.85).x - 2));
});
