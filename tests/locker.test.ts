import { describe, expect, it } from "vitest";
import { BALLS, type Build, kitFor, NEW_CAREER, RANKS } from "../lib/game/career";
import { backName, BOOTS, NEW_OUTFIT, readOutfit, shuffleKit } from "../lib/game/outfit";
import { surface } from "../lib/three/ball";

const PANELS: Record<Build, number> = { strips: 18, thirtytwo: 32, twelve: 12, eight: 8, six: 6 };

describe("balls", () => {
  it.each(Object.entries(PANELS) as [Build, number][])("%s has %i panels, and those of one shape are the same size", (build, count) => {
    const area = new Map<number, number>();
    const n = 40_000;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const [r, a] = [Math.sqrt(1 - y * y), i * 2.399963];
      const s = surface(build, Math.cos(a) * r, y, Math.sin(a) * r);
      expect(s.seam).toBeGreaterThanOrEqual(0);
      area.set(s.panel, (area.get(s.panel) ?? 0) + 1);
    }
    expect(area.size).toBe(count);
    const sizes = [...area.values()].sort((a, b) => a - b);
    const groups = { thirtytwo: [12, 20], eight: [4, 4] }[build as string] ?? [count];
    let from = 0;
    for (const g of groups) {
      const group = sizes.slice(from, (from += g));
      expect(group.at(-1)! / group[0]).toBeLessThan(build === "strips" ? 1.25 : 1.06);
    }
  });
  it("says how each ball is made truthfully", () => {
    for (const b of BALLS) expect(b.about).toContain(String(PANELS[b.build]));
  });
});

describe("outfit", () => {
  it("makes anything saved safe to wear", () => {
    expect(readOutfit(undefined, 0)).toEqual(NEW_OUTFIT);
    expect(readOutfit({ shirt: "url(x)", number: 1e9, hair: "wig" as never, name: "  <b>zoë  o'neil the third" }, 0)).toEqual({ ...NEW_OUTFIT, name: "BZOË O'NEIL " });
    expect(backName("messi10")).toBe("MESSI10");
  });
  it("keeps locked boots and balls locked, unless everything is open", () => {
    const greedy = { ...NEW_CAREER, ball: "gold", outfit: { boots: "gold" } };
    expect(kitFor(greedy, 0)).toMatchObject({ ball: { id: "classic" }, boots: BOOTS[0].upper });
    expect(kitFor(greedy, RANKS.at(-1)!.from).ball.id).toBe("gold");
    expect(kitFor(greedy, 0, true)).toMatchObject({ ball: { id: "gold" }, outfit: { boots: "gold" } });
  });
  it("shuffles the kit but not the person", () => {
    const me = { ...NEW_OUTFIT, name: "SAM", number: 7, hair: "curls" as const };
    for (let i = 0; i < 50; i++) {
      const o = shuffleKit(me, 0);
      expect(o).toMatchObject({ name: "SAM", number: 7, hair: "curls", skin: me.skin });
      expect(o.second).not.toBe(o.shirt);
      expect(readOutfit(o, 0)).toEqual(o);
    }
  });
});
