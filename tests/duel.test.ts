import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Room } from "../lib/draw/room";
import { CODE, newCode, readRoomCode } from "../lib/draw/rules";
import { COUNT_MS, DuelSession, PLAY_MS, REVEAL_MS } from "../lib/duel/session";
import { loadGoals } from "../lib/goals/load";

const goals = loadGoals().slice(0, 14);

function table(lose: () => boolean = () => false) {
  const seats = new Map<string, { hear: (from: string, m: unknown) => void; people: () => void }>();
  const room = (me: string, delay = 5): Room => ({
    me,
    send: (m) => {
      const copy = JSON.parse(JSON.stringify(m));
      for (const id of seats.keys()) if (id !== me && !lose()) setTimeout(() => seats.get(id)?.hear(me, structuredClone(copy)), delay);
    },
    people: () => [...seats.keys()],
    listen: (hear, people) => {
      seats.set(me, { hear, people });
      seats.forEach((s) => s.people());
    },
    leave: () => {
      seats.delete(me);
      seats.forEach((s) => s.people());
    },
  });
  return room;
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const wait = (ms: number) => vi.advanceTimersByTime(ms);
function pair(lose?: () => boolean, delay = 5) {
  const room = table(lose);
  const a = new DuelSession(room("a"), "Ana", true, goals, goals);
  const b = new DuelSession(room("b", delay), "Ben", false, goals, goals);
  wait(5000);
  return { a, b, room };
}
const scores = (s: DuelSession) => s.read().duel!.sides.map((x) => x.score);
const wrong = (s: DuelSession) => s.names().find((n) => n !== s.goal()!.scorer)!;

describe("live duel", () => {
  it("shows both the same goal and names, and the quicker right answer wins it", () => {
    const { a, b } = pair();
    a.start();
    wait(COUNT_MS + 50);
    for (let i = 0; i < 5; i++) {
      expect(b.goal()).toBe(a.goal());
      expect(b.names()).toEqual(a.names());
      expect(a.names()).toContain(a.goal()!.scorer);
      wait(900);
      const [first, second] = i % 2 ? [a, b] : [b, a];
      first.answer(first.goal()!.scorer);
      wait(120);
      second.answer(second.goal()!.scorer);
      wait(1000);
      expect(a.read().duel).toMatchObject({ phase: "reveal", winner: i % 2 ? "a" : "b" });
      expect(b.read().duel).toEqual(a.read().duel);
      wait(REVEAL_MS);
    }
    expect(a.read().duel!.phase).toBe("over");
    expect(scores(a)).toEqual([2, 3]);
    expect(scores(b)).toEqual([2, 3]);
    const before = a.read().duel!.goals;
    a.start();
    wait(COUNT_MS + 50);
    expect(scores(b)).toEqual([0, 0]);
    expect(b.read().duel!.goals.some((g) => before.includes(g))).toBe(false);
  });
  it("is fair to a slow connection: the time on your own screen counts", () => {
    const { a, b } = pair(undefined, 350);
    a.start();
    wait(COUNT_MS + 1000);
    b.answer(b.goal()!.scorer);
    wait(100);
    a.answer(a.goal()!.scorer);
    wait(1200);
    expect(a.read().duel!.winner).toBe("b");
  });
  it("sits you out after a wrong name, and moves on when time is up", () => {
    const { a, b } = pair();
    a.start();
    wait(COUNT_MS + 50);
    a.answer(wrong(a));
    a.answer(a.goal()!.scorer);
    wait(3000);
    expect(a.read().duel!.phase).toBe("play");
    b.answer(b.goal()!.scorer);
    wait(500);
    expect(a.read().duel).toMatchObject({ phase: "reveal", winner: "b" });
    wait(REVEAL_MS + PLAY_MS + 100);
    expect(a.read().duel!.phase).toBe("reveal");
    expect(a.read().duel!.winner).toBeUndefined();
    expect(scores(a)).toEqual([0, 1]);
  });
  it("still finishes when a third of the messages are lost", () => {
    let n = 3;
    const { a, b } = pair(() => (n = (n * 16807) % 2147483647) % 3 === 0);
    wait(10_000);
    a.start();
    for (let i = 0; i < 400 && b.read().duel!.phase !== "over"; i++) {
      if (b.read().duel!.phase === "play") b.answer(b.goal()!.scorer);
      wait(500);
    }
    expect(scores(b)).toEqual([0, 5]);
  });
  it("only takes two, and ends when one of them goes, but not for a blip", () => {
    const { a, b, room } = pair();
    const c = new DuelSession(room("c"), "Cy", false, goals, goals);
    wait(3000);
    expect(c.read().full).toBe(true);
    a.start();
    wait(COUNT_MS + 50);
    b.leave();
    wait(3000);
    expect(a.read().duel!.phase).toBe("play");
    wait(6000);
    expect(a.read().duel).toMatchObject({ phase: "over", left: true });
  });
  it("has codes that can't be mistaken for a drawing room", () => {
    const code = newCode(CODE.duel);
    expect(readRoomCode(`Duel me live\nDuel code: ${code}`, CODE.duel)).toBe(code);
    expect(readRoomCode(code)).toBeUndefined();
  });
});
