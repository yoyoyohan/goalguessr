import { describe, expect, it } from "vitest";
import { deleteKey, keyTimes, moveBall, moveBoundary, moveKey, movePlayer, putFace, putTouch, removeFace, setBallHeight, timeFace, toggleSharp, verify } from "../lib/editor/edit";
import { checkGoal } from "../lib/engine/checks";
import { compileGoal } from "../lib/engine/compile";
import { formatGoal } from "../lib/goals/format";
import { loadGoals, parseGoal } from "../lib/goals/load";
import { clipUrl, youtubeId } from "../lib/goals/reference";

const goals = loadGoals();
const get = (id: string) => goals.find((g) => g.id === id)!;
const where = (g: (typeof goals)[number], t: number) => compileGoal(g).ball(t);

describe("editing players", () => {
  const g = get("neymar-2011");
  it("puts the player exactly where they are dropped, and leaves the original alone", () => {
    const before = structuredClone(g);
    const next = movePlayer(g, "scorer", 3.33, 20, 30);
    const p = compileGoal(next).players.find((q) => q.data.id === "scorer")!.position(3.33);
    expect([p.x, p.y]).toEqual([expect.closeTo(20, 1), expect.closeTo(30, 1)]);
    expect(g).toEqual(before);
  });
  it("a gentle move eases the neighbours, and far points stay", () => {
    const next = movePlayer(g, "scorer", 4, 20, 30, true);
    const [a, b] = [g, next].map((q) => q.players.find((p) => p.id === "scorer")!.path);
    expect(a[0]).toEqual(b[0]);
    expect(b.filter((k) => !a.some((o) => o.t === k.t && o.x === k.x && o.y === k.y)).length).toBeGreaterThan(2);
  });
  it("moves, sharpens and deletes a point without passing its neighbours", () => {
    const [a, b, c] = keyTimes(g, "scorer");
    expect(keyTimes(moveKey(g, "scorer", b, c + 5), "scorer")[1]).toBeLessThan(c);
    expect(keyTimes(moveKey(g, "scorer", b, a - 5), "scorer")[1]).toBeGreaterThan(a);
    expect(toggleSharp(g, "scorer", b).players[0].path.some((k) => k.sharp)).toBe(true);
    expect(keyTimes(deleteKey(g, "scorer", b), "scorer")).not.toContain(b);
  });
});

describe("editing the ball", () => {
  it.each(goals.map((g) => [g.id, g] as const))("%s: the ball goes where it is dropped, and the move stays joined up", (_, g) => {
    for (const s of g.ball) {
      const t = (s.from + s.to) / 2;
      const b = where(g, t);
      const next = moveBall(g, t, b.x + 0.4, b.y + 0.3, true);
      const moved = where(next, t);
      expect(Math.hypot(moved.x - b.x - 0.4, moved.y - b.y - 0.3), `${s.type} at ${t}`).toBeLessThan(0.3);
      expect(checkGoal(next).filter((p) => p.rule === "structure" || p.rule === "ball-jump")).toEqual([]);
      expect(() => parseGoal(g.id, formatGoal(next))).not.toThrow();
    }
  });
  it("keeps a shot looking the same when it becomes an exact path", () => {
    const g = get("pavard-2018");
    const last = g.ball[g.ball.length - 1];
    const next = moveBall(g, last.to - 0.02, where(g, last.to - 0.02).x, where(g, last.to - 0.02).y);
    for (let t = last.from; t < last.to; t += 0.05) {
      const [a, b] = [where(g, t), where(next, t)];
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.15);
    }
  });
  it("sets the height", () => {
    const g = get("suarez-2013");
    expect(Math.abs(where(setBallHeight(g, 2, 3), 2).z - 3)).toBeLessThan(0.15);
  });
  it("adds touches inside a dribble only", () => {
    const g = get("maradona-1986");
    const s = g.ball.find((q) => q.type === "dribble")!;
    const t = (s.from + s.to) / 2 + 0.11;
    const b = where(g, t);
    expect(keyTimes(putTouch(g, t, b.x, b.y), "ball").length).toBeGreaterThanOrEqual(keyTimes(g, "ball").length);
    expect(putTouch(g, g.ball[g.ball.length - 1].from + 0.1, 30, 5)).toBe(g);
  });
  it("moves the strike and keeps the shot attached to it", () => {
    const g = get("neymar-2011");
    const next = moveBoundary(g, g.ball.length - 1, g.strikeTime + 0.1);
    expect(next.strikeTime).toBeCloseTo(g.strikeTime + 0.1, 2);
    expect(checkGoal(next).filter((p) => p.rule === "structure")).toEqual([]);
  });
});

it("a verified goal goes back to draft when its movement changes", () => {
  const g = verify(get("messi-2017"));
  expect(g.status).toBe("verified");
  expect(movePlayer(g, "scorer", 1, 30, 30).status).toBe("draft");
});

it("formats goal files exactly as they are stored", () => {
  for (const g of goals) expect(parseGoal(g.id, formatGoal(g))).toEqual(g);
});

describe("official clips", () => {
  it("reads YouTube links and nothing else", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=zw8RaB_ioRs")).toBe("zw8RaB_ioRs");
    expect(youtubeId("https://youtu.be/zw8RaB_ioRs")).toBe("zw8RaB_ioRs");
    expect(youtubeId("https://example.com/watch?v=zw8RaB_ioRs")).toBeUndefined();
    expect(youtubeId("")).toBeUndefined();
  });
  it("starts at the goal, and hides clips the owner does not share", () => {
    expect(clipUrl(get("bergkamp-2002"))).toContain("start=113");
    expect(clipUrl(get("rakitic-2018"))).toBeUndefined();
    expect(clipUrl(get("roberto-carlos-1997"))).toBeUndefined();
  });
});

describe("which way a player faces", () => {
  const g = get("neymar-2011");
  const facing = (q: typeof g, t: number) => compileGoal(q).players.find((p) => p.data.id === "scorer")!.frame(t).facing;
  const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  it("turns to the direction it is given, and only for that stretch", () => {
    const next = putFace(g, "scorer", 5, 90);
    expect(apart(facing(next, 5), 0)).toBeLessThan(0.1);
    expect(facing(next, 3)).toBe(facing(g, 3));
    expect(apart(facing(next, 7), facing(g, 7))).toBeLessThan(0.05);
  });
  it("follows the ball when told to, whichever way they run", () => {
    const next = compileGoal(putFace(g, "scorer", 3, "ball"));
    const [f, b] = [next.players.find((p) => p.data.id === "scorer")!, next.ball(3.5)];
    const p = f.position(3.5);
    expect(apart(f.frame(3.5).facing, Math.atan2(b.y - p.y, b.x - p.x))).toBeLessThan(0.3);
  });
  it("keeps stretches apart, and goes back to normal when removed", () => {
    const two = putFace(putFace(g, "scorer", 3, 0), "scorer", 5, "ball");
    const faces = timeFace(two, "scorer", 0, 1, 9).players.find((p) => p.id === "scorer")!.faces!;
    expect(faces[0].to).toBeLessThan(faces[1].from);
    expect(removeFace(removeFace(two, "scorer", 1), "scorer", 0).players).toEqual(g.players);
  });
});

it("Bergkamp faces the pass, then spins anticlockwise towards goal", () => {
  const p = compileGoal(get("bergkamp-2002")).players.find((q) => q.data.id === "scorer")!;
  const [taking, half, away] = [2.8, 3.4, 3.9].map((t) => p.frame(t).facing);
  expect(Math.sin(taking)).toBeGreaterThan(0);
  expect(half).toBeLessThan(taking);
  expect(away).toBeLessThan(half);
  expect(Math.sin(away)).toBeLessThan(-0.5);
});
