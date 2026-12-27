/** The rules of Draw the goal. One player's browser, the host's, runs them and sends everyone the result. */
export type Person = { id: string; name: string; score: number; here: boolean };
export type Settings = { rounds: number; seconds: number };
export type Phase = "lobby" | "pick" | "draw" | "reveal" | "over";
export type State = {
  host: string;
  /** Goes up each time someone else takes over as host, so that an old host who comes back knows to give way. */
  term: number;
  phase: Phase;
  settings: Settings;
  people: Person[];
  /** Who draws, in turn. */
  order: string[];
  round: number;
  turn: number;
  /** Who has named the scorer this turn, and what they got for it. */
  right: { id: string; points: number }[];
  /** Goals already drawn in this game. */
  used: string[];
  /** The goal that was drawn. Only known once the turn is over. */
  answer?: string;
  /** When this part ends, on the host's clock. */
  ends: number;
};

export type Event =
  | { type: "join"; id: string; name: string }
  | { type: "leave"; id: string }
  | { type: "settings"; settings: Settings }
  | { type: "start" }
  | { type: "ready"; id: string }
  | { type: "right"; id: string }
  | { type: "answer"; id: string; goal: string }
  | { type: "tick" };

export const MOST_PEOPLE = 10;
export const PICK_SECONDS = 20;
export const REVEAL_SECONDS = 14;
export const CHOICES = { rounds: [1, 2, 3], seconds: [60, 90, 120] };
/** What the artist gets for each friend who works it out. */
export const ARTIST_POINTS = 3;

export const newRoom = (id: string, name: string): State => ({
  host: id,
  term: 0,
  phase: "lobby",
  settings: { rounds: 2, seconds: 90 },
  people: [{ id, name, score: 0, here: true }],
  order: [],
  round: 0,
  turn: 0,
  right: [],
  used: [],
  ends: 0,
});

export const artist = (s: State): string | undefined => (s.phase === "lobby" || s.phase === "over" ? undefined : s.order[s.turn]);
const here = (s: State, id: string) => s.people.some((p) => p.id === id && p.here);
const present = (s: State) => s.people.filter((p) => p.here);

/** 10 points for an instant answer, down to 4 at the whistle. */
export const speedPoints = (left: number, seconds: number) => 4 + Math.round(6 * Math.min(Math.max(left / (seconds * 1000), 0), 1));

export function step(s: State, e: Event, now: number): State {
  switch (e.type) {
    case "join": {
      if (here(s, e.id)) return s;
      const name = freeName(e.name, present(s));
      // Someone who dropped out and came back under the same name keeps their score and their turn.
      const old = s.people.find((p) => !p.here && (p.id === e.id || p.name === e.name));
      if (old) {
        const swap = (id: string) => (id === old.id ? e.id : id);
        return { ...s, people: s.people.map((p) => (p === old ? { ...p, id: e.id, here: true } : p)), order: s.order.map(swap), right: s.right.map((r) => ({ ...r, id: swap(r.id) })) };
      }
      if (present(s).length >= MOST_PEOPLE) return s;
      return { ...s, people: [...s.people, { id: e.id, name, score: 0, here: true }], order: s.phase === "lobby" || s.phase === "over" ? s.order : [...s.order, e.id] };
    }
    case "leave": {
      if (!here(s, e.id)) return s;
      const waiting = s.phase === "lobby";
      const next = { ...s, people: waiting ? s.people.filter((p) => p.id !== e.id) : s.people.map((p) => (p.id === e.id ? { ...p, here: false } : p)) };
      if (waiting || s.phase === "over") return next;
      if (present(next).length < 2) return { ...next, phase: "over" };
      if (artist(s) === e.id && s.phase !== "reveal") return nextTurn(next, now);
      return s.phase === "draw" && everyoneRight(next) ? reveal(next, now) : next;
    }
    case "settings":
      return s.phase === "lobby" || s.phase === "over" ? { ...s, settings: e.settings } : s;
    case "start": {
      const people = present(s).map((p) => ({ ...p, score: 0 }));
      if ((s.phase !== "lobby" && s.phase !== "over") || people.length < 2) return s;
      return { ...s, people, phase: "pick", order: people.map((p) => p.id), round: 1, turn: 0, right: [], answer: undefined, ends: now + PICK_SECONDS * 1000 };
    }
    case "ready":
      return s.phase === "pick" && artist(s) === e.id ? { ...s, phase: "draw", ends: now + s.settings.seconds * 1000 } : s;
    case "right": {
      const by = artist(s);
      if (s.phase !== "draw" || e.id === by || !here(s, e.id) || s.right.some((r) => r.id === e.id)) return s;
      const points = speedPoints(s.ends - now, s.settings.seconds);
      const next = {
        ...s,
        right: [...s.right, { id: e.id, points }],
        people: s.people.map((p) => (p.id === e.id ? { ...p, score: p.score + points } : p.id === by ? { ...p, score: p.score + ARTIST_POINTS } : p)),
      };
      return everyoneRight(next) ? reveal(next, now) : next;
    }
    case "answer":
      return s.phase === "reveal" && artist(s) === e.id && !s.answer ? { ...s, answer: e.goal, used: [...s.used, e.goal] } : s;
    case "tick":
      if (s.phase === "lobby" || s.phase === "over" || now < s.ends) return s;
      return s.phase === "draw" ? reveal(s, now) : nextTurn(s, now);
  }
}

const everyoneRight = (s: State) => present(s).every((p) => p.id === artist(s) || s.right.some((r) => r.id === p.id));
const reveal = (s: State, now: number): State => ({ ...s, phase: "reveal", ends: now + REVEAL_SECONDS * 1000 });

function nextTurn(s: State, now: number): State {
  let { round, turn } = s;
  // At most once round the table, plus the wrap into the next round.
  for (let i = 0; i <= s.order.length; i++) {
    turn++;
    if (turn >= s.order.length) [turn, round] = [0, round + 1];
    if (round > s.settings.rounds) return { ...s, phase: "over" };
    if (here(s, s.order[turn])) break;
  }
  return { ...s, round, turn, phase: "pick", right: [], answer: undefined, ends: now + PICK_SECONDS * 1000 };
}

function freeName(name: string, people: Person[]) {
  let out = name;
  for (let n = 2; people.some((p) => p.name === out); n++) out = `${name} ${n}`;
  return out;
}

/** Keeps a typed name short and on one line. */
export const cleanName = (text: string) => text.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 14);

/** No vowels, so a code never spells anything, and nothing that looks like something else. */
const LETTERS = "BCDFGHJKMNPQRTVWXZ";
/** Drawing rooms have four letters and live duels have five, so one box can take either. */
export const CODE = { draw: 4, duel: 5 };
export const newCode = (size = CODE.draw) => Array.from(crypto.getRandomValues(new Uint32Array(size)), (n) => LETTERS[n % LETTERS.length]).join("");
export const readRoomCode = (text: string, size = CODE.draw) => {
  return (text.toUpperCase().match(/\b[A-Z]+\b/g) ?? []).filter((w) => w.length === size && [...w].every((c) => LETTERS.includes(c))).at(-1);
};
