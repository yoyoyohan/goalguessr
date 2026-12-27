import { describe, expect, it } from "vitest";
import { compileGoal } from "../lib/engine/compile";
import { findDrop, songTrack } from "../lib/game/drop";
import { buildEdit, editAt } from "../lib/game/edit";
import { loadGoals } from "../lib/goals/load";

const RATE = 22050;

/** A made-up song: quiet chords, a build-up with a rising roll, a short gap, then drums and bass. Then all of it again. */
function song(bpm: number, drop: number, gap: number) {
  const beat = 60 / bpm;
  const half = drop + 32 * beat;
  const out = new Float32Array(Math.floor(RATE * (half * 2 + 4)));
  let seed = 1;
  const hiss = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < out.length; i++) {
    const t = (i / RATE) % half;
    const since = t - drop;
    let v = 0.08 * Math.sin(2 * Math.PI * 330 * t);
    if (since < -gap) {
      const roll = since > -8 * beat ? 0.3 : 0.1;
      const step = (since > -4 * beat ? 0.25 : 0.5) * beat;
      v += roll * hiss() * Math.exp(-((t % step) * 40));
      // A soft kick through the opening, which must not be taken for the drop.
      if (since < -8 * beat) v += 0.25 * Math.sin(2 * Math.PI * 55 * (t % beat)) * Math.exp(-((t % beat) * 14));
    } else if (since >= 0) {
      const b = since % beat;
      v += 0.6 * Math.sin(2 * Math.PI * 50 * b) * Math.exp(-b * 12) + 0.3 * Math.sin(2 * Math.PI * 65 * t);
      if (Math.floor(since / beat) % 2) v += 0.3 * hiss() * Math.exp(-b * 25);
    } else v = 0;
    out[i] = v;
  }
  return out;
}

describe("finding the drop in a song", () => {
  for (const [bpm, drop, gap] of [[128, 45, 0.2], [174, 30.5, 0], [140, 61.3, 0.4], [150, 22.7, 0], [120, 38, 0.1], [200, 40, 0.3]])
    it(`finds the first one at ${bpm} beats a minute`, () => {
      const found = findDrop(song(bpm, drop, gap), RATE);
      expect(Math.abs(found.drop - drop)).toBeLessThan(0.03);
      expect(Math.abs(found.bpm - bpm)).toBeLessThan(0.6);
    });
  it("copes with silence and very short files", () => {
    for (const samples of [new Float32Array(0), new Float32Array(400), new Float32Array(RATE * 20)]) {
      const found = findDrop(samples, RATE);
      expect(found.drop).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(found.bpm)).toBe(true);
    }
  });
});

it("puts the strike on the drop at any song speed", () => {
  for (const g of loadGoals()) {
    const { goalTime } = compileGoal(g);
    for (const bpm of [114, 128, 149, 150, 174, 189, 190, 227]) {
      const e = buildEdit({ strikeTime: g.strikeTime, goalTime, duration: g.duration }, songTrack("x", bpm), true);
      expect(editAt(e, e.drop).t, g.id).toBeCloseTo(g.strikeTime, 5);
      expect(e.length, `${g.id} ${bpm}`).toBeGreaterThanOrEqual(6 - 1e-9);
      expect(e.length, `${g.id} ${bpm}`).toBeLessThanOrEqual(10.6);
    }
  }
});
