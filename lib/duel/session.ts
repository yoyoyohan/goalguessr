import type { Goal } from "../goals/schema";
import type { Room } from "../draw/room";
import { cleanName } from "../draw/rules";
import { hash, shuffled } from "../game/random";
import { options } from "../game/quick";
import { FIVE } from "../game/five";

/** A live duel: two players see the same goal at the same time, and the first to name the scorer wins it. */
export type Side = { id: string; name: string; score: number };
export type Answer = { name: string; right: boolean; /** Milliseconds since the goal started on that player's own screen. */ ms: number };
export type Duel = {
  host: string;
  phase: "lobby" | "count" | "play" | "reveal" | "over";
  sides: Side[];
  goals: string[];
  at: number;
  /** Goes up with every rematch, so that late messages from the last one are ignored. */
  game: number;
  answers: Record<string, Answer>;
  winner?: string;
  /** Someone has gone, so there is nobody left to play. */
  left?: boolean;
};
type Wire = { k: "hello"; name: string } | { k: "state"; duel: Duel } | { k: "answer"; game: number; at: number; name: string; ms: number };

export const COUNT_MS = 3000;
/** Time to answer each goal. */
export const PLAY_MS = 20_000;
export const REVEAL_MS = 3500;
/** After the first right answer the other one may still be on its way, and could have been quicker. */
const GRACE_MS = 600;
const REPEAT_MS = 1500;
/** A connection may drop for a moment. Only a longer gap ends the duel. */
const GONE_MS = 6000;

export class DuelSession {
  private duel?: Duel;
  private view: { duel?: Duel; me: string; full: boolean };
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private beat: ReturnType<typeof setInterval>;
  private shown = "";
  private shownAt = 0;
  private name: string;
  private missing = 0;

  constructor(
    private room: Room,
    name: string,
    create: boolean,
    private pool: Goal[],
    private all: Goal[],
    private now: () => number = Date.now,
  ) {
    this.name = cleanName(name) || "Player";
    if (create) this.duel = { host: room.me, phase: "lobby", sides: [{ id: room.me, name: this.name, score: 0 }], goals: [], at: 0, game: 0, answers: {} };
    this.view = { duel: this.duel, me: room.me, full: false };
    room.listen(
      (from, m) => {
        try {
          this.hear(from, m as Wire);
        } catch {
          // Something that is not from this game.
        }
      },
      () => this.people(),
    );
    const speak = () => (this.hosting ? this.share() : !this.playing && this.room.send({ k: "hello", name: this.name } satisfies Wire));
    this.beat = setInterval(() => {
      this.people();
      speak();
    }, REPEAT_MS);
    if (!create) speak();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  read = () => this.view;
  get hosting() {
    return this.duel?.host === this.room.me;
  }
  private get playing() {
    return this.duel?.sides.some((s) => s.id === this.room.me) ?? false;
  }
  leave() {
    clearInterval(this.beat);
    clearTimeout(this.timer);
    this.listeners.clear();
    this.room.leave();
  }

  goal = (): Goal | undefined => this.all.find((g) => g.id === this.duel?.goals[this.duel.at]);
  /** The same four names in the same order on both screens. */
  names = (): string[] => {
    const goal = this.goal();
    if (!goal || !this.duel) return [];
    let seed = hash(`${this.duel.goals.join()} ${this.duel.at}`);
    return options(goal, this.all, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  };

  private share = () => this.duel && this.room.send({ k: "state", duel: this.duel } satisfies Wire);
  private show(duel: Duel) {
    this.duel = duel;
    const turn = `${duel.game}.${duel.at}`;
    if (duel.phase === "play" && this.shown !== turn) [this.shown, this.shownAt] = [turn, this.now()];
    this.view = { duel, me: this.room.me, full: !this.playing && duel.sides.length >= 2 };
    this.listeners.forEach((fn) => fn());
  }
  private set(part: Partial<Duel>) {
    if (!this.duel) return;
    this.show({ ...this.duel, ...part });
    this.share();
  }
  private after(ms: number, then: () => void) {
    clearTimeout(this.timer);
    this.timer = setTimeout(then, ms);
  }

  /** Only the host's copy runs the game from here. */
  start = () => {
    const d = this.duel;
    if (!d || !this.hosting || d.sides.length < 2 || (d.phase !== "lobby" && d.phase !== "over")) return;
    // Goals from the last game are left out while there are enough others.
    const fresh = this.pool.filter((g) => !d.goals.includes(g.id));
    const goals = shuffled(fresh.length >= FIVE ? fresh : this.pool).slice(0, FIVE).map((g) => g.id);
    this.set({ phase: "count", goals, at: 0, game: d.game + 1, answers: {}, winner: undefined, left: false, sides: d.sides.map((s) => ({ ...s, score: 0 })) });
    this.after(COUNT_MS, () => this.play(0));
  };
  private play = (at: number) => {
    this.set({ phase: "play", at, answers: {}, winner: undefined });
    this.after(PLAY_MS, this.settle);
  };
  private settle = () => {
    const d = this.duel;
    if (d?.phase !== "play") return;
    const [first] = Object.entries(d.answers).filter(([, a]) => a.right).sort((a, b) => a[1].ms - b[1].ms);
    this.set({ phase: "reveal", winner: first?.[0], sides: d.sides.map((s) => (s.id === first?.[0] ? { ...s, score: s.score + 1 } : s)) });
    this.after(REVEAL_MS, () => {
      const last = d.at + 1 >= d.goals.length;
      if (last) return this.set({ phase: "over" });
      this.play(d.at + 1);
    });
  };

  answer = (name: string) => {
    const d = this.duel;
    if (d?.phase !== "play" || d.answers[this.room.me]) return;
    const ms = this.now() - this.shownAt;
    if (this.hosting) return this.take(this.room.me, name, ms);
    this.room.send({ k: "answer", game: d.game, at: d.at, name, ms } satisfies Wire);
    this.show({ ...d, answers: { ...d.answers, [this.room.me]: { name, ms, right: name === this.goal()?.scorer } } });
  };
  private take(id: string, name: string, ms: number) {
    const d = this.duel;
    if (d?.phase !== "play" || d.answers[id] || !d.sides.some((s) => s.id === id)) return;
    const right = name === this.goal()?.scorer;
    const answers = { ...d.answers, [id]: { name: String(name).slice(0, 60), right, ms: Math.min(Math.max(Number(ms) || 0, 0), PLAY_MS) } };
    this.set({ answers });
    if (Object.keys(answers).length >= 2) this.after(150, this.settle);
    else if (right) this.after(GRACE_MS, this.settle);
  }

  private people() {
    const d = this.duel;
    if (!d) return;
    const here = this.room.people();
    const gone = d.sides.filter((s) => !here.includes(s.id));
    if (!gone.length) this.missing = 0;
    if (!gone.length || d.left) return;
    if (d.phase === "lobby" && this.hosting) return this.set({ sides: d.sides.filter((s) => !gone.includes(s)) });
    if (d.phase === "lobby" || d.phase === "over") return;
    this.missing ||= this.now();
    if (this.now() - this.missing < GONE_MS) return;
    clearTimeout(this.timer);
    this.show({ ...d, phase: "over", left: true });
  }

  private hear(from: string, m: Wire) {
    const d = this.duel;
    if (m.k === "state") {
      if (this.hosting || m.duel.host !== from || (d && d.host !== from) || !Array.isArray(m.duel.sides)) return;
      // Our own answer stays up while it is on its way to the host.
      const mine = d?.answers[this.room.me];
      const same = d && d.game === m.duel.game && d.at === m.duel.at && m.duel.phase === "play";
      if (same && mine && !m.duel.answers[this.room.me]) {
        this.room.send({ k: "answer", game: d.game, at: d.at, name: mine.name, ms: mine.ms } satisfies Wire);
        return this.show({ ...m.duel, answers: { ...m.duel.answers, [this.room.me]: mine } });
      }
      return this.show(m.duel);
    }
    if (!d || !this.hosting) return;
    if (m.k === "hello") {
      const old = d.sides.find((s) => s.id === from);
      if (!old && d.sides.length < 2 && d.phase === "lobby") {
        const name = cleanName(String(m.name)) || "Player";
        return this.set({ sides: [...d.sides, { id: from, name: name === d.sides[0].name ? `${name} 2` : name, score: 0 }] });
      }
      return this.share();
    }
    if (m.k === "answer" && m.game === d.game && m.at === d.at) this.take(from, m.name, m.ms);
  }
}
