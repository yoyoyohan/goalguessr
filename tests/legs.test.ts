import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compileGoal, RATE, type CompiledGoal } from "../lib/engine/compile";
import { loadGoals } from "../lib/goals/load";
import { createFigure, FIGURE_SCALE } from "../lib/three/figure";

const SIDES = [0, 1] as const;

for (const goal of loadGoals()) {
  describe(`legs in ${goal.id}`, () => {
    let compiled: CompiledGoal;
    let figures: { player: CompiledGoal["players"][number]; pose: ReturnType<typeof createFigure> }[] = [];
    // One goal at a time: all of them together do not fit in memory.
    beforeAll(() => {
      compiled = compileGoal(goal);
      figures = compiled.players.map((player) => ({ player, pose: createFigure(compiled, player) }));
    });
    afterAll(() => {
      figures = [];
    });

    it("keeps planted feet still on the grass", () => {
      const slides: number[] = [];
      for (const { player, pose } of figures)
        for (let i = 1; i < goal.duration * RATE; i++) {
          const [a, b] = [pose((i - 1) / RATE), pose(i / RATE)];
          const m = player.frame(i / RATE).motion;
          if (m.stretch > 0 || m.lift > 0 || m.reach > 0) continue;
          for (const s of SIDES)
            if (Math.max(a.toe[s][1], b.toe[s][1]) < 0.045 * FIGURE_SCALE)
              slides.push(Math.hypot(b.toe[s][0] - a.toe[s][0], b.toe[s][2] - a.toe[s][2]) * RATE);
        }
      slides.sort((a, b) => a - b);
      expect(slides.length).toBeGreaterThan(1000);
      expect(slides[Math.floor(slides.length * 0.9)]).toBeLessThan(0.3);
    });

    it("puts a foot on the ball at every touch", () => {
      for (const { player, pose } of figures)
        for (const s of goal.ball) {
          if (s.type !== "dribble" || s.player !== player.data.id) continue;
          for (const { t } of s.touches) {
            const b = compiled.ball(t);
            const j = pose(t);
            const gap = Math.min(...SIDES.map((n) => Math.hypot(j.toe[n][0] - b.x, j.toe[n][1] - b.z, j.toe[n][2] - b.y)));
            expect(gap, `${player.data.id} at ${t}s`).toBeLessThan(0.3);
          }
        }
    });
  });
}
