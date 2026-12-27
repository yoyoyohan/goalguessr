import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { addPiece, readMark } from "../lib/draw/board";
import type { Room } from "../lib/draw/room";
import { artist, newCode, newRoom, readRoomCode, speedPoints, step } from "../lib/draw/rules";
import { Session } from "../lib/draw/session";
import { nearly } from "../lib/game/match";
import { goalSchema } from "../lib/goals/schema";

const dir = "goals";
const goals = readdirSync(dir).filter((f) => f.endsWith(".json")).slice(0, 12).map((f) => goalSchema.parse(JSON.parse(readFileSync(`${dir}/${f}`, "utf8"))));

/** A room in memory. `lose` drops messages, `log` keeps every one that was sent. */
function table(lose: () => boolean = () => false) {
  const seats = new Map<string, { hear: (from: string, m: unknown) => void; people: () => void }>();
  const log: { from: string; m: Record<string, unknown> }[] = [];
  const change = () => seats.forEach((s) => s.people());
  const room = (me: string): Room => {
    seats.set(me, { hear: () => {}, people: () => {} });
    return {
      me,
      send: (m) => {
        const copy = JSON.parse(JSON.stringify(m));
        log.push({ from: me, m: copy });
        for (const [id, s] of seats) if (id !== me && !lose()) setTimeout(() => s.hear(me, structuredClone(copy)), 5);
      },
      people: () => [...seats.keys()],
      listen: (hear, people) => {
        seats.set(me, { hear, people });
        change();
      },
      leave: () => {
        seats.delete(me);
        change();
      },
    };
  };
  return { room, log, seats };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const wait = (ms: number) => vi.advanceTimersByTime(ms);

function game(names: string[], lose?: () => boolean) {
  const t = table(lose);
  const all = names.map((n, i) => new Session(t.room(n.toLowerCase()), n, i === 0, goals, goals));
  wait(lose ? 20_000 : 2500);
  return { all, log: t.log };
}
const states = (all: Session[]) => all.map((s) => s.read().state!);

describe("draw the goal", () => {
  it("plays a whole game: everyone draws, everyone scores, and the turn ends once all have it", () => {
    const { all } = game(["Ana", "Ben", "Cy"]);
    expect(states(all).map((s) => s.people.length)).toEqual([3, 3, 3]);
    all[0].start();
    for (let turn = 0; turn < 6; turn++) {
      const pen = all.find((s) => s.drawer === s.read().me)!;
      expect(pen.read().options).toHaveLength(3);
      expect(all.filter((s) => s !== pen).every((s) => !s.read().options.length && !s.read().goal)).toBe(true);
      const goal = pen.read().options[1];
      pen.choose(goal);
      wait(100);
      expect(states(all).map((s) => s.phase)).toEqual(["draw", "draw", "draw"]);
      pen.down("pen", 100, 100);
      pen.move(200, 200);
      pen.move(300, 260);
      pen.up();
      pen.down("attacker", 500, 500);
      pen.up();
      wait(200);
      for (const s of all) expect(s.read().marks).toEqual(pen.read().marks);
      for (const s of all) if (s !== pen) s.guess(goal.scorer);
      wait(100);
      expect(states(all).every((s) => s.phase === "reveal" && s.answer === goal.id && s.right.length === 2)).toBe(true);
      wait(14_500);
    }
    for (const s of states(all)) {
      expect(s.phase).toBe("over");
      expect(new Set(s.used).size).toBe(6);
      expect(s.people.every((p) => p.score > 40)).toBe(true);
    }
    all.forEach((s) => s.leave());
  });

  it("never sends the answer to anyone while they can still guess", () => {
    const { all, log } = game(["Ana", "Ben", "Cy"]);
    all[0].start();
    const goal = all[0].read().options[0];
    all[0].choose(goal);
    wait(50);
    log.length = 0;
    all[1].guess("Somebody Else");
    wait(80_000);
    expect(all[0].read().hints).toHaveLength(3);
    expect(all[1].read().hints).toEqual(all[0].read().hints);
    const sent = JSON.stringify(log.filter((l) => l.from === "ana"));
    expect(sent).not.toContain(goal.id);
    expect(sent.toLowerCase()).not.toContain(goal.scorer.toLowerCase());
    // A right guess is announced without its text, and a near miss does not give the name away either.
    all[1].guess(goal.scorer);
    all[2].guess(`${goal.scorer}x`);
    wait(50);
    const verdicts = log.filter((l) => l.m.k === "verdict").slice(-2).map((l) => l.m);
    expect(verdicts.map((v) => [v.result, v.text])).toEqual([["right", undefined], ["close", undefined]]);
    all.forEach((s) => s.leave());
  });

  it("copes with one message in three getting lost", () => {
    let n = 7;
    const { all } = game(["Ana", "Ben", "Cy"], () => (n = (n * 16807) % 2147483647) % 3 === 0);
    all[0].start();
    wait(3000);
    all[0].choose(all[0].read().options[0]);
    for (let i = 0; i < 5; i++) {
      all[0].down("ball", 100 * i, 50);
      for (let k = 1; k < 30; k++) {
        all[0].move(100 * i, 50 + k * 12);
        wait(20);
      }
      all[0].up();
    }
    all[0].undo();
    wait(40_000);
    for (const s of all) expect(s.read().marks).toEqual(all[0].read().marks);
    expect(all[0].read().marks).toHaveLength(4);
    all.forEach((s) => s.leave());
  });

  it("carries on when the host leaves, and skips an artist who has gone", () => {
    const { all } = game(["Ana", "Ben", "Cy", "Di"]);
    all[0].start();
    all[0].choose(all[0].read().options[0]);
    wait(50);
    all[0].leave();
    wait(3000);
    const rest = all.slice(1);
    expect(states(rest).map((s) => [s.host, artist(s), s.phase])).toEqual(rest.map(() => ["ben", "ben", "pick"]));
    rest[0].leave();
    wait(3000);
    expect(artist(rest[1].read().state!)).toBe("cy");
    rest[1].leave();
    wait(3000);
    expect(rest[2].read().state!.phase).toBe("over");
    rest[2].leave();
  });

  it("puts a host who drops out and comes back behind the new one, with their score", () => {
    const { room, seats } = table();
    const all = ["Ana", "Ben", "Cy"].map((n, i) => new Session(room(n.toLowerCase()), n, i === 0, goals, goals));
    wait(2500);
    all[0].start();
    all[0].choose(all[0].read().options[0]);
    wait(50);
    all[1].guess(all[0].read().goal!.scorer);
    wait(50);
    const seat = seats.get("ana")!;
    seats.delete("ana");
    wait(3000);
    expect(all[1].read().state!.host).toBe("ben");
    seats.set("ana", seat);
    wait(5000);
    for (const s of states(all)) {
      expect(s.host).toBe("ben");
      expect(s.people.map((p) => [p.id, p.score > 0, p.here])).toEqual([["ana", true, true], ["ben", true, true], ["cy", false, true]]);
    }
    all.forEach((s) => s.leave());
  });

  it("only believes the host about the game and the artist about the board", () => {
    const { all } = game(["Ana", "Ben", "Cy"]);
    all[0].start();
    all[0].choose(all[0].read().options[0]);
    wait(50);
    const cheat = (all[1] as unknown as { room: Room }).room;
    cheat.send({ k: "verdict", who: "ben", result: "right" });
    cheat.send({ k: "state", state: { ...all[0].read().state, host: "ben", phase: "over" }, left: 0 });
    cheat.send({ k: "ink", turn: "1.0", id: 1, tool: "pen", at: 0, points: [1, 1] });
    cheat.send({ k: "answer", goal: goals[0].id });
    for (const bad of [null, 5, "x", {}, { k: "state" }, { k: "board" }]) cheat.send(bad as object);
    wait(50);
    expect(all[2].read().state).toMatchObject({ host: "ana", phase: "draw", right: [] });
    expect(all[2].read().marks).toEqual([]);
    all.forEach((s) => s.leave());
  });
});

describe("rules", () => {
  it("rewards speed, keeps names apart and lets someone back in with their score", () => {
    expect([speedPoints(90_000, 90), speedPoints(0, 90)]).toEqual([10, 4]);
    let s = step(newRoom("a", "Sam"), { type: "join", id: "b", name: "Sam" }, 0);
    expect(s.people.map((p) => p.name)).toEqual(["Sam", "Sam 2"]);
    s = step(step(s, { type: "join", id: "c", name: "Jo" }, 0), { type: "start" }, 0);
    s = step(step(s, { type: "ready", id: "a" }, 0), { type: "right", id: "c" }, 0);
    expect(s.people.map((p) => p.score)).toEqual([3, 0, 10]);
    s = step(step(s, { type: "leave", id: "c" }, 0), { type: "join", id: "d", name: "Jo" }, 0);
    expect(s.people[2]).toMatchObject({ id: "d", score: 10, here: true });
    expect(s.order).toEqual(["a", "b", "d"]);
    expect(step(s, { type: "right", id: "d" }, 0)).toBe(s);
  });
  it("reads a code out of a whole message", () => {
    const code = newCode();
    expect(readRoomCode(`Draw the goal with me. Room code: ${code}`)).toBe(code);
    expect(readRoomCode(code.toLowerCase())).toBe(code);
    expect(readRoomCode("hello")).toBeUndefined();
  });
  it("refuses marks that are not marks, and puts late pieces in place", () => {
    expect(readMark({ id: 1, tool: "pen", at: 0, points: [1, "2"] })).toBeUndefined();
    expect(readMark({ id: 1, tool: "virus", at: 0, points: [1, 2] })).toBeUndefined();
    expect(readMark({ id: 1, tool: "pen", at: 0, points: Array(5000).fill(1) })).toBeUndefined();
    const one = addPiece([], { id: 1, tool: "pen", at: 0, points: [1, 2, 3, 4] });
    expect(addPiece(one, { id: 1, tool: "pen", at: 8, points: [9, 9] })).toBe(one);
    expect(addPiece(one, { id: 1, tool: "pen", at: 4, points: [5, 6] })[0].points).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("spots a near miss", () => {
    expect(nearly("ronaldoo", ["Ronaldo"])).toBe(true);
    expect(nearly("Ronaldo", ["Ronaldo"])).toBe(false);
    expect(nearly("Messi", ["Ronaldo"])).toBe(false);
  });
});
