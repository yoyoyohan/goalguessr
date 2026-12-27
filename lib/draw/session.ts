import { initials } from "../game/score";
import { isCorrect, nearly } from "../game/match";
import { shuffled } from "../game/random";
import type { Goal } from "../goals/schema";
import { addPiece, isStamp, LONGEST, type Mark, MOST_MARKS, readMark, type Tool } from "./board";
import type { Room } from "./room";
import { artist, cleanName, type Event, newRoom, type Settings, type State, step } from "./rules";

/** A line in the list beside the board. */
export type Line = { key: number; who: string; kind: "wrong" | "right" | "close"; text?: string };
export type View = {
  me: string;
  /** Nothing until the room answers. */
  state?: State;
  marks: Mark[];
  hints: string[];
  lines: Line[];
  /** For the artist: three goals to choose from, then the chosen one. */
  options: Goal[];
  goal?: Goal;
  /** Milliseconds left, as of `at` on this device's clock. */
  left: number;
  at: number;
  /** This player's last guess was one or two letters out. */
  close: boolean;
};

type Wire =
  | { k: "hello"; name: string }
  | { k: "state"; state: State; left: number }
  | { k: "ready" | "start" }
  | { k: "guess"; text: string }
  | { k: "verdict"; who: string; result: Line["kind"]; text?: string }
  | { k: "hints"; turn: string; list: string[] }
  | { k: "ink"; turn: string; id: number; tool: Tool; at: number; points: number[] }
  | { k: "board"; turn: string; marks: [number, number][] }
  | { k: "want"; turn: string; ids: number[] }
  | { k: "answer"; goal: string };

const REPEAT = 2000;
const INK_EVERY = 90;
const turnOf = (s: State) => `${s.round}.${s.turn}`;

/**
 * One player's side of a drawing room. The host's copy also runs the rules.
 * Only the artist's browser knows the goal, so it judges the guesses. Nobody else is sent the answer until the turn is over.
 */
export class Session {
  private view: View;
  private listeners = new Set<() => void>();
  private timers: ReturnType<typeof setInterval>[] = [];
  private lineKey = 0;
  private markId = 0;
  private drawing?: Mark;
  private sent = 0;
  private inkTimer?: ReturnType<typeof setTimeout>;
  private judged = new Set<string>();
  private name: string;

  constructor(
    private room: Room,
    name: string,
    create: boolean,
    private goals: Goal[],
    private all: Goal[],
    private now: () => number = Date.now,
  ) {
    this.name = cleanName(name) || "Player";
    this.view = { me: room.me, state: create ? newRoom(room.me, this.name) : undefined, marks: [], hints: [], lines: [], options: [], left: 0, at: now(), close: false };
    room.listen(
      (from, message) => {
        try {
          this.hear(from, message as Wire);
        } catch {
          // Something that is not from this game, or from a newer version of it.
        }
      },
      () => this.people(),
    );
    this.timers = [setInterval(() => this.beat(), 250), setInterval(() => this.repeat(), REPEAT)];
    if (!create) this.send({ k: "hello", name: this.name });
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  read = () => this.view;
  get hosting() {
    return this.view.state?.host === this.view.me;
  }
  get drawer() {
    return this.view.state ? artist(this.view.state) : undefined;
  }

  leave() {
    this.timers.forEach(clearInterval);
    clearTimeout(this.inkTimer);
    this.listeners.clear();
    this.room.leave();
  }

  private send = (m: Wire) => this.room.send(m);
  private set(part: Partial<View>) {
    this.view = { ...this.view, ...part };
    this.listeners.forEach((fn) => fn());
  }

  // ---- the host's part

  private apply(e: Event) {
    const old = this.view.state;
    if (!old || !this.hosting) return;
    const next = step(old, e, this.now());
    if (next !== old) this.adopt(next, next.ends - this.now(), true);
  }
  start = () => this.apply({ type: "start" });
  change = (settings: Settings) => this.apply({ type: "settings", settings });

  private people() {
    const { state } = this.view;
    if (!state) return;
    const here = this.room.people();
    // The next in line runs the game if the host has gone.
    if (!here.includes(state.host)) {
      const heir = state.people.find((p) => p.here && here.includes(p.id));
      if (heir?.id !== this.view.me) return;
      this.view = { ...this.view, state: { ...state, host: this.view.me, term: state.term + 1 } };
      this.apply({ type: "leave", id: state.host });
      this.share();
    }
    if (this.hosting) for (const p of this.view.state!.people) if (p.here && !here.includes(p.id)) this.apply({ type: "leave", id: p.id });
  }

  private share() {
    const { state } = this.view;
    if (state && this.hosting) this.send({ k: "state", state, left: state.ends - this.now() });
  }

  // ---- everyone

  private adopt(state: State, left: number, mine = false) {
    const old = this.view.state;
    const fresh = !old || turnOf(old) !== turnOf(state) || (old.phase !== "pick" && state.phase === "pick");
    const part: Partial<View> = { state, left, at: this.now() };
    if (fresh) {
      Object.assign(part, { marks: [], hints: [], lines: [], options: [], goal: undefined, close: false });
      this.drawing = undefined;
      this.markId = 0;
      this.judged.clear();
      if (state.phase === "pick" && artist(state) === this.view.me) part.options = this.deal(state.used);
    }
    this.set(part);
    if (mine) this.share();
    if (state.phase === "reveal" && !state.answer && this.view.goal && artist(state) === this.view.me) this.tell(this.view.goal.id);
  }

  private tell(goal: string) {
    if (this.hosting) this.apply({ type: "answer", id: this.view.me, goal });
    else this.send({ k: "answer", goal });
  }

  /** An easy, a middling and a hard goal, by three different players. */
  private deal(used: string[]): Goal[] {
    // A long game can use up every goal. Then they start again.
    const fresh = this.goals.filter((g) => !used.includes(g.id));
    const left = shuffled(fresh.length >= 3 ? fresh : this.goals);
    const picked: Goal[] = [];
    for (const wanted of [(g: Goal) => g.difficulty <= 2, (g: Goal) => g.difficulty === 3, (g: Goal) => g.difficulty >= 4, () => true, () => true, () => true]) {
      const g = left.find((x) => wanted(x) && !picked.some((p) => p.scorer === x.scorer));
      if (g && picked.length < 3) picked.push(g);
    }
    return picked;
  }

  private beat() {
    if (this.hosting) this.apply({ type: "tick" });
    const { state, options, goal, left, at } = this.view;
    if (!state || artist(state) !== this.view.me) return;
    const remaining = left - (this.now() - at);
    if (state.phase === "pick" && !goal && options.length && remaining < 1500) this.choose(options[0]);
    if (state.phase === "draw" && goal) {
      const gone = 1 - remaining / (state.settings.seconds * 1000);
      const list = [goal.competition, String(goal.year), initials(goal.scorer)].filter((_, i) => gone > [0.35, 0.55, 0.75][i]);
      if (list.length > this.view.hints.length) {
        this.set({ hints: list });
        this.send({ k: "hints", turn: turnOf(state), list });
      }
    }
  }

  /** Messages can get lost, so what matters is said again every couple of seconds. */
  private repeat() {
    const { state, me, goal, marks, hints } = this.view;
    if (!state || !state.people.some((p) => p.id === me && p.here)) return this.send({ k: "hello", name: this.name });
    this.people();
    this.share();
    if (artist(state) !== me || !goal) return;
    if (state.phase === "pick") this.send({ k: "ready" });
    if (state.phase === "reveal" && !state.answer) this.tell(goal.id);
    if (state.phase === "pick" || state.phase === "lobby") return;
    this.send({ k: "board", turn: turnOf(state), marks: marks.map((m) => [m.id, m.points.length]) });
    if (hints.length) this.send({ k: "hints", turn: turnOf(state), list: hints });
  }

  private hear(from: string, m: Wire) {
    const { state, me } = this.view;
    if (m.k === "state") {
      const { host, people } = m.state;
      if (from !== host || !Array.isArray(people) || people.length > 40) return;
      // Only the host speaks for the room, until someone has taken over from it.
      if (state && from !== state.host && !(m.state.term > state.term)) return;
      return this.adopt(m.state, m.left);
    }
    if (!state) return;
    if (this.hosting) {
      if (m.k === "hello") {
        this.apply({ type: "join", id: from, name: cleanName(String(m.name)) || "Player" });
        return this.share();
      }
      if (m.k === "ready") return this.apply({ type: "ready", id: from });
      if (m.k === "answer" && this.all.some((g) => g.id === m.goal)) return this.apply({ type: "answer", id: from, goal: m.goal });
    }
    const drawer = artist(state);
    if (m.k === "guess" && drawer === me) return this.judge(from, String(m.text).slice(0, 40));
    if (m.k === "want" && drawer === me && m.turn === turnOf(state)) return this.view.marks.filter((x) => m.ids.includes(x.id)).slice(0, 20).forEach((x) => this.ink(x, 0));
    // The rest is only believed when it comes from whoever is drawing.
    if (from !== drawer) return;
    if (m.k === "verdict") return this.verdict(m.who, m.result, m.text);
    if (!("turn" in m) || m.turn !== turnOf(state)) return;
    if (m.k === "hints") return this.set({ hints: m.list.slice(0, 3).map((h) => String(h).slice(0, 40)) });
    if (m.k === "ink") {
      const piece = readMark(m);
      if (piece) this.set({ marks: addPiece(this.view.marks, piece) });
    }
    if (m.k === "board") {
      const listed = new Map(m.marks);
      const kept = this.view.marks.filter((x) => listed.has(x.id));
      if (kept.length !== this.view.marks.length) this.set({ marks: kept });
      const ids = m.marks.filter(([id, length]) => kept.find((x) => x.id === id)?.points.length !== length).map(([id]) => id);
      if (ids.length) this.send({ k: "want", turn: m.turn, ids: ids.slice(0, 20) });
    }
  }

  private verdict(who: string, kind: Line["kind"], text?: string) {
    const person = this.view.state?.people.find((p) => p.id === who);
    if (!person) return;
    if (this.hosting && kind === "right") this.apply({ type: "right", id: who });
    const line: Line = { key: this.lineKey++, who: person.name, kind, text: kind === "wrong" ? String(text ?? "").slice(0, 40) : undefined };
    this.set({ lines: [...this.view.lines, line].slice(-40), close: who === this.view.me ? kind === "close" : this.view.close });
  }

  // ---- guessing

  guess = (text: string) => this.send({ k: "guess", text });

  private judge(who: string, text: string) {
    const { goal, state } = this.view;
    if (!goal || state?.phase !== "draw" || this.judged.has(who) || !text.trim()) return;
    const result = isCorrect(text, goal.acceptedAnswers) ? "right" : nearly(text, goal.acceptedAnswers) ? "close" : "wrong";
    if (result === "right") this.judged.add(who);
    this.send({ k: "verdict", who, result, ...(result === "wrong" ? { text } : {}) });
    this.verdict(who, result, text);
  }

  // ---- drawing

  choose = (goal: Goal) => {
    if (this.drawer !== this.view.me || this.view.goal) return;
    this.set({ goal, options: [] });
    if (this.hosting) this.apply({ type: "ready", id: this.view.me });
    else this.send({ k: "ready" });
  };

  private get canDraw() {
    return this.view.state?.phase === "draw" && this.drawer === this.view.me;
  }

  down(tool: Tool, x: number, y: number): void {
    if (!this.canDraw) return;
    // Pressing on a player that is already there picks it up.
    const near = isStamp(tool) ? this.view.marks.find((m) => isStamp(m.tool) && Math.hypot(m.points[0] - x, m.points[1] - y) < 38) : undefined;
    if (!near && this.view.marks.length >= MOST_MARKS) return;
    this.drawing = near ?? { id: ++this.markId, tool, points: [x, y] };
    this.sent = 0;
    if (near) this.move(x, y);
    else this.put(this.drawing);
  }

  move(x: number, y: number): void {
    const m = this.drawing;
    if (!m || !this.canDraw) return;
    if (isStamp(m.tool)) return this.put({ ...m, points: [x, y] });
    const n = m.points.length;
    if (Math.hypot(m.points[n - 2] - x, m.points[n - 1] - y) < 5) return;
    if (n + 2 > LONGEST) {
      const [a, b] = m.points.slice(-2);
      this.up();
      this.down(m.tool, a, b);
      return this.move(x, y);
    }
    this.put({ ...m, points: [...m.points, x, y] });
  }

  up() {
    const m = this.drawing;
    if (!m) return;
    clearTimeout(this.inkTimer);
    this.inkTimer = undefined;
    this.drawing = undefined;
    // The whole mark once more, in case a piece was lost on the way.
    this.ink(m, 0);
  }

  undo = () => this.wipe(this.view.marks.slice(0, -1));
  clear = () => this.wipe([]);

  private wipe(marks: Mark[]) {
    if (!this.canDraw) return;
    this.drawing = undefined;
    this.set({ marks });
    this.send({ k: "board", turn: turnOf(this.view.state!), marks: marks.map((m) => [m.id, m.points.length]) });
  }

  private put(m: Mark) {
    this.drawing = m;
    this.set({ marks: this.view.marks.some((x) => x.id === m.id) ? this.view.marks.map((x) => (x.id === m.id ? m : x)) : [...this.view.marks, m] });
    this.inkTimer ??= setTimeout(() => {
      this.inkTimer = undefined;
      const now = this.drawing;
      if (!now) return;
      this.ink(now, isStamp(now.tool) ? 0 : this.sent);
      this.sent = now.points.length;
    }, INK_EVERY);
  }

  private ink(m: Mark, at: number) {
    this.send({ k: "ink", turn: turnOf(this.view.state!), id: m.id, tool: m.tool, at, points: m.points.slice(at) });
  }
}
