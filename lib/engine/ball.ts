import type { BallSegment, Goal } from "../goals/schema";
import { PITCH } from "./pitch";

export type BallState = { x: number; y: number; z: number; segment: number };
export type Touch = { t: number; x: number; y: number };

type Flight = Exclude<BallSegment, { type: "dribble" }>;

const GRAVITY = 9.81;
/** How quickly grass slows a rolling ball, in m/s per second. */
const ROLL_SLOWDOWN = 3.5;

export function buildBall(goal: Goal) {
  const segments = goal.ball;
  const goalTime = segments[segments.length - 1].to;
  const pieces = segments.map((s, i) =>
    s.track ? tracked(s.track) : s.type === "dribble" ? dribble(segments, i) : flight(s, startHeight(segments, i)),
  );
  const last = pieces[pieces.length - 1];
  const intoNet = netEntry(goal, last, goalTime);

  const at = (t: number): BallState => {
    if (t > goalTime) return { ...intoNet(t - goalTime), segment: segments.length - 1 };
    let i = 0;
    while (i < segments.length - 1 && t >= segments[i + 1].from) i++;
    return { ...pieces[i](Math.min(Math.max(t, segments[i].from), segments[i].to)), segment: i };
  };

  const touches: Touch[] = segments.flatMap((s) => (s.type === "dribble" ? s.touches : []));
  return { at, touches, goalTime };
}

export function segmentStart(s: BallSegment): [number, number] {
  return s.type === "dribble" ? [s.touches[0].x, s.touches[0].y] : s.path[0];
}

function segmentEnd(s: BallSegment): [number, number] {
  if (s.type === "dribble") {
    const l = s.touches[s.touches.length - 1];
    return [l.x, l.y];
  }
  return s.path[s.path.length - 1];
}

function endHeight(s: BallSegment): number {
  if (s.type === "dribble") return 0;
  return s.endHeight ?? (s.type === "shot" ? (s.height ?? 0) : 0);
}

function startHeight(segments: BallSegment[], i: number): number {
  const s = segments[i];
  if (s.type !== "dribble" && s.startHeight !== undefined) return s.startHeight;
  return i > 0 ? endHeight(segments[i - 1]) : 0;
}

/**
 * Touch by touch. After each touch the ball jumps ahead of the runner, then
 * friction slows it until the runner catches up at the next touch.
 */
function dribble(segments: BallSegment[], i: number) {
  const s = segments[i] as Extract<BallSegment, { type: "dribble" }>;
  const nodes: Touch[] = [...s.touches];
  const previous = segments[i - 1];
  if (nodes[0].t > s.from) {
    const [x, y] = previous ? segmentEnd(previous) : [nodes[0].x, nodes[0].y];
    nodes.unshift({ t: s.from, x, y });
  }
  const next = segments[i + 1];
  if (next && nodes[nodes.length - 1].t < s.to) {
    const [x, y] = segmentStart(next);
    nodes.push({ t: s.to, x, y });
  }
  const dropFrom = startHeight(segments, i);

  return (t: number) => {
    let n = 0;
    while (n < nodes.length - 2 && t >= nodes[n + 1].t) n++;
    const a = nodes[n];
    const b = nodes[n + 1] ?? a;
    const dt = b.t - a.t;
    const u = dt > 0 ? Math.min((t - a.t) / dt, 1) : 0;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    // Longer pushes leave the foot harder and slow down more, but never faster than grass
    // really slows a ball. Measured against footage of the Maradona run.
    const grass = (ROLL_SLOWDOWN * dt * dt) / (2 * dist || 1);
    const drag = Math.max(0.35, Math.min(0.35 + dist * 0.07, 0.8, grass));
    const k = (1 + drag) * u - drag * u * u;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: dropAndBounce(dropFrom, t - s.from) };
  };
}

/**
 * Follows a path read from footage, smoothly through every point. A bounce keeps
 * its hard corner, and so does the moment a foot meets the ball at either end.
 */
function tracked(points: NonNullable<BallSegment["track"]>) {
  const last = points.length - 1;
  const slope = (i: number, j: number, k: number) => (points[j][k] - points[i][k]) / (points[j][0] - points[i][0]);
  const bounce = (i: number) => i > 0 && i < last && points[i][3] < 0.12 && points[i - 1][3] > points[i][3] + 0.05 && points[i + 1][3] > points[i][3] + 0.05;
  const tangent = (i: number, k: number, side: 1 | -1) => {
    if (i === 0) return slope(0, 1, k);
    if (i === last) return slope(last - 1, last, k);
    if (bounce(i)) return side > 0 ? slope(i, i + 1, k) : slope(i - 1, i, k);
    const before = points[i][0] - points[i - 1][0];
    const after = points[i + 1][0] - points[i][0];
    return (slope(i - 1, i, k) * after + slope(i, i + 1, k) * before) / (before + after);
  };
  return (t: number) => {
    let i = 0;
    while (i < last - 1 && t >= points[i + 1][0]) i++;
    const dt = points[i + 1][0] - points[i][0];
    const u = Math.min(Math.max((t - points[i][0]) / dt, 0), 1);
    const at = (k: number) => {
      const [a, b] = [points[i][k], points[i + 1][k]];
      const [m, n] = [tangent(i, k, 1) * dt, tangent(i + 1, k, -1) * dt];
      return a + m * u + (3 * (b - a) - 2 * m - n) * u * u + (2 * (a - b) + m + n) * u * u * u;
    };
    return { x: at(1), y: at(2), z: Math.max(0, at(3)) };
  };
}

function dropAndBounce(from: number, t: number): number {
  if (from <= 0) return 0;
  const fall = Math.sqrt((2 * from) / GRAVITY);
  if (t < fall) return from - (GRAVITY * t * t) / 2;
  const up = Math.sqrt(2 * GRAVITY * from * 0.08);
  const b = t - fall;
  return Math.max(0, up * b - (GRAVITY * b * b) / 2);
}

function flight(s: Flight, h0: number) {
  const peak = Math.max(s.height ?? 0, h0, endHeight(s));
  const h1 = endHeight(s);
  const airborne = peak > 0.6;
  // A rolling ball loses more pace than one in the air. A hard shot loses the least.
  const drag = s.type === "shot" ? 0.2 : airborne ? 0.12 : 0.32;

  const lengths = [0];
  for (let i = 1; i < s.path.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(s.path[i][0] - s.path[i - 1][0], s.path[i][1] - s.path[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const [sx, sy] = s.path[0];
  const [ex, ey] = s.path[s.path.length - 1];
  const chord = Math.hypot(ex - sx, ey - sy) || 1;
  // To the right of travel, with y pointing down the screen.
  const side = { x: -(ey - sy) / chord, y: (ex - sx) / chord };

  const a = Math.sqrt(Math.max(peak - h0, 0));
  const d = Math.sqrt(Math.max(peak - h1, 0));

  return (t: number) => {
    const u = s.to > s.from ? (t - s.from) / (s.to - s.from) : 1;
    const k = (1 + drag) * u - drag * u * u;
    const at = k * total;
    let i = 1;
    while (i < lengths.length - 1 && at > lengths[i]) i++;
    const f = lengths[i] > lengths[i - 1] ? (at - lengths[i - 1]) / (lengths[i] - lengths[i - 1]) : 0;
    // The bend tightens late, as spin takes over from pace.
    const bend = ((s.curve ?? 0) * (k - k * k * k)) / 0.3849;
    return {
      x: s.path[i - 1][0] + (s.path[i][0] - s.path[i - 1][0]) * f + side.x * bend,
      y: s.path[i - 1][1] + (s.path[i][1] - s.path[i - 1][1]) * f + side.y * bend,
      z: Math.max(0, h0 + 2 * a * (a + d) * u - (a + d) ** 2 * u * u),
    };
  };
}

/** After crossing the line the ball is caught by the net and drops. */
function netEntry(goal: Goal, shot: (t: number) => { x: number; y: number; z: number }, goalTime: number) {
  const end = shot(goalTime);
  const before = shot(goalTime - 0.02);
  let vx = (end.x - before.x) / 0.02;
  const vy = Math.min((end.y - before.y) / 0.02, -4);
  const seg = goal.ball[goal.ball.length - 1];
  if (seg.type === "shot" && seg.hits === "right-post") vx = -Math.abs(vy) * 0.45;
  if (seg.type === "shot" && seg.hits === "left-post") vx = Math.abs(vy) * 0.45;
  const depth = PITCH.netDepth - 0.35;
  const tau = depth / -vy;
  const reach = Math.min(Math.max(end.x + vx * tau, PITCH.leftPost + 0.25), PITCH.rightPost - 0.25);
  return (t: number) => {
    const k = 1 - Math.exp(-t / tau);
    const settle = 0.5 * (1 - Math.exp(-Math.max(0, t - tau * 2) / 0.3));
    return { x: end.x + (reach - end.x) * k, y: end.y - depth * k + settle, z: Math.max(0, end.z - (GRAVITY * t * t) / 2) };
  };
}
