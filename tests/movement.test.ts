import { describe, expect, it } from "vitest";
import { compileGoal } from "../lib/engine/compile";
import { loadGoals } from "../lib/goals/load";
import { createFigure } from "../lib/three/figure";

const get = (id: string) => compileGoal(loadGoals().find((g) => g.id === id)!);
type Compiled = ReturnType<typeof compileGoal>;
const at = (c: Compiled, id: string, t: number) => c.players.find((p) => p.data.id === id)!.position(t);
const speedX = (c: Compiled, id: string, t: number) => (at(c, id, t + 0.02).x - at(c, id, t - 0.02).x) / 0.04;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("Maradona 1986", () => {
  const c = get("maradona-1986");

  it("pushes the ball ahead and catches it up between touches", () => {
    const run = c.touches.filter((k) => k.t >= 2.4);
    run.slice(1).forEach((k, i) => {
      const from = run[i].t;
      const dt = k.t - from;
      const early = gap(c.ball(from + dt * 0.1), c.ball(from));
      const late = gap(c.ball(k.t), c.ball(k.t - dt * 0.1));
      expect(early).toBeGreaterThan(late * 1.5);
    });
  });

  it("cuts inside Butcher, who keeps going outside and only then chases", () => {
    const cut = 7.03;
    expect(speedX(c, "scorer", cut + 0.4)).toBeLessThan(-2);
    expect(speedX(c, "butcher", cut + 0.2)).toBeGreaterThan(0.5);
    expect(speedX(c, "butcher", cut + 1.3)).toBeLessThan(-1);
  });

  it("goes outside Fenwick", () => {
    expect(at(c, "scorer", 9.1).x).toBeGreaterThan(at(c, "fenwick", 9.1).x + 0.5);
  });

  it.each([["beardsley", 4.5], ["reid", 8.5], ["fenwick", 10]] as const)("leaves %s behind", (id, t) => {
    expect(at(c, id, t).y).toBeGreaterThan(at(c, "scorer", t).y + 1);
  });

  it("rounds the keeper on the right", () => {
    expect(at(c, "scorer", 10.9).x).toBeGreaterThan(at(c, "keeper", 10.9).x + 1);
  });
});

describe("Roberto Carlos 1997", () => {
  const c = get("roberto-carlos-1997");

  it("goes round the outside of the wall and bends back in", () => {
    let t = c.goal.strikeTime;
    while (c.ball(t).y > 23.6) t += 0.005;
    expect(c.ball(t).x).toBeGreaterThan(at(c, "w4", t).x + 0.5);
    expect(c.ball(t).x).toBeGreaterThan(c.ball(c.goal.strikeTime).x + 1);
    expect(c.ball(c.goalTime).x).toBeLessThan(37.66);
  });
});

describe("Bergkamp 1998", () => {
  const c = get("bergkamp-1998");
  const speed = (t: number) => gap(c.ball(t + 0.02), c.ball(t)) / 0.02;

  it("kills the long pass with the first touch", () => {
    expect(speed(3.5)).toBeGreaterThan(14);
    expect(speed(4.0)).toBeLessThan(6);
  });
  it("then cuts inside", () => expect(c.ball(5.3).x).toBeLessThan(c.ball(4.2).x - 1));
});

describe("celebrations", () => {
  const goals = loadGoals().filter((g) => g.celebration);

  it.each(goals.map((g) => [g.id, g] as const))("%s carries on after the ball goes in", (_, g) => {
    const c = compileGoal(g);
    const scorer = c.players.find((p) => p.data.id === "scorer")!;
    const gestures = (scorer.data.events ?? []).filter((e) => e.t > c.goalTime);
    expect(gestures.length).toBeGreaterThan(0);
    expect(g.duration - c.goalTime).toBeGreaterThan(5);
    expect(g.celebration!.look!).toBeGreaterThan(c.goalTime);
    expect(gap(scorer.frame(g.duration), scorer.frame(c.goalTime))).toBeGreaterThan(1);
  });

  it("puts the overhead kick on the ball", () => {
    const c = get("ronaldo-2018");
    const pose = createFigure(c, c.players.find((p) => p.data.id === "scorer")!);
    const t = c.goal.strikeTime;
    const b = c.ball(t);
    const near = Math.min(...pose(t).toe.map((p) => Math.hypot(p[0] - b.x, p[1] - b.z, p[2] - b.y)));
    expect(near).toBeLessThan(0.35);
  });
});
