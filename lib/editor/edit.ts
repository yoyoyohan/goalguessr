import { buildBall } from "../engine/ball";
import { buildPath } from "../engine/track";
import type { BallSegment, Face, Goal, PathPoint, PlayerEvent, Track } from "../goals/schema";

/** Every change returns a new goal and leaves the old one alone, which is what makes undo simple. */

/** Two keyframes closer than this are treated as the same one. */
export const SNAP = 0.04;
/** How far a gentle drag reaches either side, in seconds. */
const REACH = 0.22;
const GAP = 0.02;

const round = (v: number) => Math.round(v * 100) / 100 + 0;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const pull = (dt: number) => (Math.abs(dt) > REACH * 3 ? 0 : Math.exp(-0.5 * (dt / REACH) ** 2));

/** A verified goal that changes has to be checked again. */
function edited(goal: Goal, change: (copy: Goal) => void): Goal {
  const copy = structuredClone(goal);
  change(copy);
  copy.status = "draft";
  return copy;
}

const playerOf = (goal: Goal, id: string) => goal.players.find((p) => p.id === id)!;
const keyAt = <T>(list: T[], time: (k: T) => number, t: number) => list.findIndex((k) => Math.abs(time(k) - t) <= SNAP);

/** A name to show for anyone, such as "Defender 2" for a player nobody has named yet. */
export function nameOf(goal: Goal, id: string): string {
  if (id === "ball") return "Ball";
  const p = goal.players.find((q) => q.id === id);
  if (!p) return id;
  if (p.label) return p.label;
  if (p.role === "keeper") return "Goalkeeper";
  const same = goal.players.filter((q) => q.side === p.side && !q.label && q.role !== "keeper");
  return `${p.side === "attack" ? "Teammate" : "Defender"} ${same.indexOf(p) + 1}`;
}

export const segmentAt = (goal: Goal, t: number) => {
  let i = 0;
  while (i < goal.ball.length - 1 && t >= goal.ball[i + 1].from) i++;
  return i;
};

/** Puts a player somewhere at one moment. A gentle move eases the points around it along too. */
export function movePlayer(goal: Goal, id: string, t: number, x: number, y: number, gentle = false): Goal {
  return edited(goal, (g) => {
    const p = playerOf(g, id);
    const now = buildPath(p.path)(t);
    const [dx, dy] = [x - now.x, y - now.y];
    if (gentle)
      for (const k of p.path) {
        const w = pull(k.t - t);
        [k.x, k.y] = [round(k.x + dx * w), round(k.y + dy * w)];
      }
    const i = keyAt(p.path, (k) => k.t, t);
    if (i >= 0) Object.assign(p.path[i], { x: round(x), y: round(y) });
    else p.path = [...p.path, { t: round(t), x: round(x), y: round(y) }].sort((a, b) => a.t - b.t);
  });
}

/** Moves the ball at one moment. Flights become an exact path first, so the ball goes just where it is put. */
export function moveBall(goal: Goal, t: number, x: number, y: number, gentle = false): Goal {
  const i = segmentAt(goal, t);
  const s = goal.ball[i];
  if (s.type === "dribble" && !s.track) return putTouch(goal, t, x, y);
  const now = buildBall(goal).at(t);
  return bend(goal, i, t, x - now.x, y - now.y, 0, gentle);
}

export function setBallHeight(goal: Goal, t: number, z: number, gentle = false): Goal {
  const i = segmentAt(goal, t);
  if (goal.ball[i].type === "dribble" && !goal.ball[i].track) return goal;
  return bend(goal, i, t, 0, 0, z - buildBall(goal).at(t).z, gentle);
}

function bend(goal: Goal, index: number, t: number, dx: number, dy: number, dz: number, gentle: boolean): Goal {
  return edited(goal, (g) => {
    const ball = buildBall(goal);
    g.ball[index].track ??= exact(goal.ball[index], ball.at, index);
    const track = g.ball[index].track!;
    if (!track.some((p) => Math.abs(p[0] - t) <= SNAP)) {
      const b = ball.at(t);
      track.push([round(t), b.x, b.y, b.z]);
      track.sort((a, b) => a[0] - b[0]);
    }
    for (const s of g.ball)
      for (const p of s.track ?? []) {
        const w = Math.abs(p[0] - t) <= SNAP ? 1 : gentle ? pull(p[0] - t) : 0;
        if (!w) continue;
        p[1] = round(p[1] + dx * w);
        p[2] = round(p[2] + dy * w);
        p[3] = round(Math.max(0, p[3] + dz * w));
      }
    // The last point is on the goal line by definition.
    const last = g.ball[g.ball.length - 1];
    if (last.track) last.track[last.track.length - 1][2] = 0;
    settle(goal, g);
  });
}

/** Writes down where the ball is now, often enough that it looks the same afterwards. */
function exact(s: BallSegment, at: (t: number) => { x: number; y: number; z: number }, index: number): Track {
  const n = Math.max(2, Math.ceil((s.to - s.from) / 0.08));
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = s.from + ((s.to - s.from) * k) / n;
    const b = at(clamp(t, s.from + (index ? 1e-6 : 0), s.to - 1e-6));
    return [k === 0 ? s.from : k === n ? s.to : round(t), round(b.x), round(b.y), round(b.z)] as Track[number];
  });
}

type Spot = [number, number];
const startOf = (s: BallSegment): Spot | undefined =>
  s.track ? [s.track[0][1], s.track[0][2]] : s.type === "dribble" ? (s.touches[0].t <= s.from + SNAP ? [s.touches[0].x, s.touches[0].y] : undefined) : s.path[0];
const endOf = (s: BallSegment): Spot | undefined =>
  s.track ? [s.track[s.track.length - 1][1], s.track[s.track.length - 1][2]] : s.type === "dribble" ? undefined : s.path[s.path.length - 1];

function pin(s: BallSegment, end: "start" | "end", [x, y]: Spot) {
  if (s.track) {
    const p = s.track[end === "start" ? 0 : s.track.length - 1];
    [p[1], p[2]] = [x, y];
  }
  if (s.type !== "dribble") s.path[end === "start" ? 0 : s.path.length - 1] = [x, y];
  else if (end === "start" && !s.track && s.touches[0].t <= s.from + SNAP) Object.assign(s.touches[0], { x, y });
}

/** Keeps the parts of the move joined up, and the touches and ends on the exact path. */
function settle(before: Goal, g: Goal) {
  const moved = (a?: Spot, b?: Spot) => Boolean(b && (!a || a[0] !== b[0] || a[1] !== b[1]));
  for (let i = 0; i < g.ball.length - 1; i++) {
    const [a, b] = [g.ball[i], g.ball[i + 1]];
    const [end, start] = [endOf(a), startOf(b)];
    if (moved(startOf(before.ball[i + 1]), start)) pin(a, "end", start!);
    else if (moved(endOf(before.ball[i]), end)) pin(b, "start", end!);
  }
  const ball = buildBall(g);
  for (const s of g.ball) {
    if (!s.track) continue;
    if (s.type === "dribble") {
      for (const k of s.touches) {
        const b = ball.at(clamp(k.t, s.from, s.to - 1e-6));
        [k.x, k.y] = [round(b.x), round(b.y)];
      }
      continue;
    }
    const [first, last] = [s.track[0], s.track[s.track.length - 1]];
    s.path = [[first[1], first[2]], [last[1], last[2]]];
    s.startHeight = first[3];
    s.endHeight = last[3];
    s.height = Math.max(...s.track.map((p) => p[3]));
  }
}

/** Adds a touch, or moves the one already there. Only a dribble has touches. */
export function putTouch(goal: Goal, t: number, x: number, y: number): Goal {
  const i = segmentAt(goal, t);
  const s = goal.ball[i];
  if (s.type !== "dribble") return goal;
  const base = s.track ? moveBall(goal, t, x, y, true) : goal;
  return edited(base, (g) => {
    const d = g.ball[i];
    if (d.type !== "dribble") return;
    const k = keyAt(d.touches, (q) => q.t, t);
    if (k >= 0) Object.assign(d.touches[k], { x: round(x), y: round(y) });
    else d.touches = [...d.touches, { t: round(clamp(t, d.from, d.to)), x: round(x), y: round(y) }].sort((a, b) => a.t - b.t);
    settle(base, g);
  });
}

/** The times that can be picked up on the timeline: a player's points, or the ball's touches. */
export function keyTimes(goal: Goal, id: string): number[] {
  if (id !== "ball") return playerOf(goal, id).path.map((k) => k.t);
  return goal.ball.flatMap((s) => (s.type === "dribble" ? s.touches.map((k) => k.t) : []));
}

function listOf(g: Goal, id: string, t: number): { t: number }[] | undefined {
  if (id !== "ball") return playerOf(g, id).path;
  const s = g.ball.find((q) => q.type === "dribble" && q.touches.some((k) => Math.abs(k.t - t) <= SNAP / 2));
  return s?.type === "dribble" ? s.touches : undefined;
}

export function moveKey(goal: Goal, id: string, from: number, to: number): Goal {
  return edited(goal, (g) => {
    const list = listOf(g, id, from);
    if (!list) return;
    const i = list.findIndex((k) => Math.abs(k.t - from) <= SNAP / 2);
    if (i < 0) return;
    const s = id === "ball" ? g.ball.find((q) => q.type === "dribble" && (q.touches as unknown) === list) : undefined;
    const lo = i ? list[i - 1].t + GAP : (s?.from ?? 0);
    const hi = i < list.length - 1 ? list[i + 1].t - GAP : (s?.to ?? g.duration);
    list[i].t = round(clamp(to, lo, hi));
    settle(goal, g);
  });
}

export function deleteKey(goal: Goal, id: string, t: number): Goal {
  const list = listOf(goal, id, t);
  if (!list || list.length < 2) return goal;
  return edited(goal, (g) => {
    const copy = listOf(g, id, t)!;
    copy.splice(copy.findIndex((k) => Math.abs(k.t - t) <= SNAP / 2), 1);
  });
}

export const pointAt = (goal: Goal, id: string, t: number): PathPoint | undefined =>
  id === "ball" ? undefined : playerOf(goal, id).path.find((k) => Math.abs(k.t - t) <= SNAP / 2);

export function toggleSharp(goal: Goal, id: string, t: number): Goal {
  return edited(goal, (g) => {
    const k = pointAt(g, id, t);
    if (!k) return;
    if (k.sharp) delete k.sharp;
    else k.sharp = true;
  });
}

/** Moves the moment one part of the move ends and the next begins. Both parts stretch to fit. */
export function moveBoundary(goal: Goal, index: number, to: number): Goal {
  const [a, b] = [goal.ball[index - 1], goal.ball[index]] as [BallSegment, BallSegment | undefined];
  const t = round(clamp(to, a.from + 0.1, (b?.to ?? goal.duration) - (b ? 0.1 : 0.5)));
  return edited(goal, (g) => {
    stretch(g.ball[index - 1], a.from, t);
    if (b) stretch(g.ball[index], t, b.to);
    g.strikeTime = g.ball[g.ball.length - 1].from;
  });
}

function stretch(s: BallSegment, from: number, to: number) {
  const fit = (t: number) => round(from + ((t - s.from) / (s.to - s.from)) * (to - from));
  s.track?.forEach((p) => (p[0] = fit(p[0])));
  if (s.type === "dribble") s.touches.forEach((k) => (k.t = fit(k.t)));
  [s.from, s.to] = [from, to];
}

export function putEvent(goal: Goal, id: string, index: number, event: PlayerEvent | null): Goal {
  return edited(goal, (g) => {
    const p = playerOf(g, id);
    const events = [...(p.events ?? [])];
    if (event) events[index] = { ...event, t: round(event.t) };
    else events.splice(index, 1);
    events.sort((a, b) => a.t - b.t);
    if (events.length) p.events = events;
    else delete p.events;
  });
}

/** How long a player needs to turn right round, in seconds. */
const TURN = 0.35;

const facesOf = (goal: Goal, id: string) => playerOf(goal, id).faces ?? [];
export const faceAt = (goal: Goal, id: string, t: number) => facesOf(goal, id).findIndex((f) => t >= f.from && t <= f.to);

/** Points a player at the ball or in a direction, in degrees. Changes the stretch they are in, or starts a new one. */
export function putFace(goal: Goal, id: string, t: number, at: Face["at"]): Goal {
  return edited(goal, (g) => {
    const faces = facesOf(g, id);
    const i = faceAt(g, id, t);
    const way = at === "ball" ? at : Math.round(at) + 0;
    if (i >= 0) faces[i].at = way;
    else {
      const before = faces.findLast((f) => f.to < t);
      const after = faces.find((f) => f.from > t);
      // Start early, so they have finished turning by now.
      const from = Math.max(t - TURN, before ? before.to + GAP : 0);
      const to = Math.min(t + 1, after ? after.from - GAP : g.duration);
      faces.push({ from: round(from), to: round(Math.max(to, from)), at: way });
      faces.sort((a, b) => a.from - b.from);
    }
    playerOf(g, id).faces = faces;
  });
}

/** Changes when a stretch starts and ends, without running into the ones beside it. */
export function timeFace(goal: Goal, id: string, index: number, from: number, to: number): Goal {
  return edited(goal, (g) => {
    const faces = facesOf(g, id);
    const lo = index ? faces[index - 1].to + GAP : 0;
    const hi = index < faces.length - 1 ? faces[index + 1].from - GAP : g.duration;
    const start = clamp(from, lo, hi);
    Object.assign(faces[index], { from: round(start), to: round(clamp(to, start, hi)) });
  });
}

export function removeFace(goal: Goal, id: string, index: number): Goal {
  return edited(goal, (g) => {
    const p = playerOf(g, id);
    p.faces = facesOf(g, id).filter((_, i) => i !== index);
    if (!p.faces.length) delete p.faces;
  });
}

export const rename = (goal: Goal, id: string, label: string) => edited(goal, (g) => void (playerOf(g, id).label = label));
export const verify = (goal: Goal): Goal => ({ ...goal, status: "verified" });
export const unverify = (goal: Goal): Goal => ({ ...goal, status: "draft" });
/** Lining the video up does not change the movement, so a verified goal stays verified. */
export const setReferenceStart = (goal: Goal, start: number): Goal => ({ ...goal, referenceStart: round(Math.max(0, start)) });
