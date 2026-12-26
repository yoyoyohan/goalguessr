import { describe, expect, it } from "vitest";
import { compileGoal } from "../lib/engine/compile";
import { loadGoals } from "../lib/goals/load";
import { createFigure } from "../lib/three/figure";
import { createFraming, followAngle } from "../lib/three/framing";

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

describe("Bergkamp 2002", () => {
  const c = get("bergkamp-2002");

  it("sends the ball round one side of Dabizas and runs round the other", () => {
    const flick = c.goal.ball[2].from;
    let t = flick;
    while (c.ball(t).y > at(c, "dab", t).y) t += 0.01;
    expect(c.ball(t).x).toBeLessThan(at(c, "dab", t).x);
    while (at(c, "scorer", t).y > at(c, "dab", t).y) t += 0.01;
    expect(at(c, "scorer", t).x).toBeGreaterThan(at(c, "dab", t).x);
  });
  it("lifts the ball with the flick", () => expect(c.ball(c.goal.ball[2].from + 0.4).z).toBeGreaterThan(0.8));
});

describe("traced ball paths", () => {
  const traced = loadGoals().flatMap((g) => g.ball.filter((s) => s.track).map((s) => [`${g.id} ${s.type} at ${s.from}s`, g, s] as const));

  it.each(traced)("%s goes through every reading", (_, g, s) => {
    const { ball } = compileGoal(g);
    for (const [t, x, y, z] of s.track!) {
      const b = ball(Math.min(Math.max(t, s.from + 1e-6), s.to - 1e-6));
      expect(Math.hypot(b.x - x, b.y - y, b.z - z)).toBeLessThan(0.05);
    }
  });

  it("makes the Çalhanoğlu free kick swerve late", () => {
    const c = get("calhanoglu-2014");
    const bend = (a: number, b: number) => Math.abs(c.ball(b).x - c.ball(a).x);
    const s = c.goal.strikeTime;
    expect(bend(s + 0.45, s + 0.8)).toBeLessThan(0.6);
    expect(bend(s + 0.8, c.goalTime)).toBeGreaterThan(1.2);
  });
});

describe("camera", () => {
  it.each(loadGoals().map((g) => [g.id, g] as const))("%s has no camera shake", (_, g) => {
    const c = compileGoal(g);
    const { framing } = createFraming(c);
    const step = 1 / 30;
    const views = Array.from({ length: Math.floor(g.duration / step) }, (_, i) => framing(i * step, followAngle(c), 0.72, true));
    // How suddenly the picture changes pace, in screen widths a second squared.
    const jolt = views.slice(2).map((v, i) => {
      const [a, b] = [views[i], views[i + 1]];
      return Math.hypot(v.x - 2 * b.x + a.x, v.z - 2 * b.z + a.z, v.span - 2 * b.span + a.span) / step ** 2 / b.span;
    });
    expect(Math.max(...jolt)).toBeLessThan(4);
  });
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
