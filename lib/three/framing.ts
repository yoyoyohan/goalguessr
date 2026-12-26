import type { CompiledGoal } from "../engine/compile";
import { PITCH } from "../engine/pitch";

/** Radians. turn 0 looks from behind the attack, tilt 0 is ground level. */
export type Angle = { turn: number; tilt: number };

type P = [number, number];

/** The picture never gets tighter than this, in metres across. */
const TIGHTEST = 12;
/** Closer in for the celebration. */
const TIGHTEST_AFTER = 5.6;
/** Camera samples a second, and how far before and after the clip they run. */
const SAMPLES = 30;
const MARGIN = 1.5;
/** Seconds. Higher is steadier, but slower to follow the ball. */
const STEADY = 0.5;
const POSTS: P[] = [
  [PITCH.leftPost - 0.4, 0],
  [PITCH.rightPost + 0.4, 0],
];

/**
 * The best side to watch a goal from: behind the finish, so the shot runs up a
 * tall phone screen. Central goals are seen from slightly to one side, or the
 * scorer would hide the ball.
 */
export function followAngle(goal: CompiledGoal): Angle {
  const b = goal.ball(goal.goal.strikeTime);
  // An overhead kick only reads from the side.
  if (goal.goal.strikePose === "bicycle") return { turn: 0.5, tilt: 0.36 };
  const turn = Math.atan2(b.x - PITCH.centreX, b.y + 3);
  return { turn: Math.abs(turn) < 0.3 ? -0.22 : Math.min(Math.max(turn, -0.8), 0.8), tilt: 0.56 };
}

/**
 * Works out the camera for any moment, so nobody has to set it by hand. The ball
 * and whoever is on it are always in the picture, and the goal comes in as the
 * chance gets close.
 */
export function createFraming(goal: CompiledGoal) {
  const segments = goal.goal.ball;
  const strike = goal.goal.strikeTime;
  const place = (id: string | undefined, t: number): P | undefined => {
    const p = goal.players.find((q) => q.data.id === id)?.position(t);
    return p && [p.x, p.y];
  };
  const setPiece = segments[0].type === "loose";
  const last = segments.length - 1;
  const before = segments[last - 1];
  const scorerId = segments[last].player ?? (before?.type === "dribble" ? before.player : before?.receiver);
  const celebration = goal.goal.celebration;
  /** 0 while the goal is being scored, 1 once the picture is about the scorer. */
  const after = (t: number) => (celebration ? smooth((t - goal.goalTime - 0.5) / 1.3) : 0);

  // Swing round far enough to see the scorer's face, from slightly to one side.
  const look = goal.players.find((p) => p.data.id === scorerId)?.frame(celebration?.look ?? goal.goal.duration - 1.5);
  let around = 0;
  if (celebration && look) {
    const front = Math.atan2(Math.cos(look.facing), Math.sin(look.facing));
    const gap = front - followAngle(goal).turn;
    const turn = Math.atan2(Math.sin(gap), Math.cos(gap));
    around = Math.sign(turn) * Math.max(Math.abs(turn) - 0.6, 0);
  }

  function celebrating(t: number): P[] {
    const w = after(t);
    if (!w) return wanted(t);
    const now = Math.min(t, goal.goal.duration);
    const hero = place(scorerId, now) ?? [PITCH.centreX, 0];
    // Let people in gradually as they arrive. Popping them in would jolt the camera.
    const company = goal.players.map((p): P => {
      const q = p.position(now);
      const near = smooth((4.2 - Math.hypot(q.x - hero[0], q.y - hero[1])) / 2.2);
      return mix(hero, [q.x, q.y], near * w);
    });
    return [...wanted(t).map((p) => mix(p, hero, w)), ...company];
  }

  function wanted(t: number): P[] {
    const now = Math.min(Math.max(t, 0), goal.goalTime);
    const b = goal.ball(now);
    const ball: P = [b.x, b.y];
    const points = [ball];
    const s = segments[b.segment];
    const next = segments[b.segment + 1];
    const u = smooth((now - s.from) / (s.to - s.from));

    if (s.type === "dribble") points.push(place(s.player, now) ?? ball);
    else if (s.type === "loose") points.push(place(s.player ?? next?.player, now) ?? ball);
    else {
      const previous = segments[b.segment - 1];
      const hitter = place(s.player ?? previous?.player, now);
      const receiver = place(s.type === "shot" ? undefined : (s.receiver ?? next?.player), now);
      // Let go of the passer and pick up the receiver as the ball travels. Stay with a scorer.
      if (hitter) points.push(s.type === "shot" ? mix(hitter, ball, Math.hypot(hitter[0] - b.x, hitter[1] - b.y) > 22 ? u : 0) : mix(hitter, ball, u));
      if (receiver) points.push(mix(ball, receiver, u));
    }

    const away = Math.hypot(b.x - PITCH.centreX, b.y);
    const close = Math.max(smooth((24 - away) / 12), smooth((now - strike + 1.4) / 1.1), setPiece ? 1 : 0);
    for (const post of POSTS) points.push(mix(ball, post, close));
    return points;
  }

  // What has to be in the picture, sampled once for the whole clip and a little either side.
  const count = Math.ceil((goal.goal.duration + 2 * MARGIN) * SAMPLES) + 1;
  const time = (i: number) => i / SAMPLES - MARGIN;
  const subjects = Array.from({ length: count }, (_, i) => celebrating(time(i)));
  let shot: { key: string; x: number[]; z: number[]; span: number[] } | undefined;

  /**
   * Plans the whole camera move in one go, the way an operator who knows the goal
   * would: wide enough early, then long slow curves instead of chasing each touch.
   */
  function plan(angle: Angle, aspect: number, follow: boolean) {
    const flatten = Math.sin(angle.tilt);
    const [x, z, span]: number[][] = [[], [], []];
    subjects.forEach((points, i) => {
      const turn = angle.turn + (follow ? swing(time(i)).turn : 0);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      let [l, r, near, far] = [Infinity, -Infinity, -Infinity, Infinity];
      for (const [px, pz] of points) {
        // Sideways and towards the camera, as the camera sees them.
        const across = px * c - pz * s;
        const toward = px * s + pz * c;
        [l, r, near, far] = [Math.min(l, across), Math.max(r, across), Math.max(near, toward), Math.min(far, toward)];
      }
      const across = (l + r) / 2;
      const toward = (near + far) / 2;
      x.push(across * c + toward * s);
      z.push(-across * s + toward * c);
      // Things nearer the camera look bigger, so deep pictures need extra room.
      const deep = near - far;
      const tightest = TIGHTEST + (TIGHTEST_AFTER - TIGHTEST) * after(time(i));
      span.push(Math.max(tightest, (r - l) * 1.14 + 4 + deep * 0.12, (deep * flatten + 4.5) * aspect * 1.3));
    });
    return { x: steady(x), z: steady(z), span: steady(widest(span)) };
  }

  function framing(t: number, angle: Angle, aspect: number, follow = false) {
    const key = [angle.turn, angle.tilt, aspect, follow].join();
    if (shot?.key !== key) shot = { key, ...plan(angle, aspect, follow) };
    const at = Math.min(Math.max((t + MARGIN) * SAMPLES, 0), count - 1.001);
    const i = Math.floor(at);
    const pick = (list: number[]) => list[i] + (list[i + 1] - list[i]) * (at - i);
    return { x: pick(shot.x), z: pick(shot.z), span: pick(shot.span) };
  }

  /** How far the camera moves off its usual angle at this moment. It comes round and drops lower. */
  const swing = (t: number): Angle => {
    const w = celebration ? smooth((t - goal.goalTime - 0.6) / 2.2) : 0;
    return { turn: around * w, tilt: -0.22 * w };
  };
  return { framing, swing, after };
}

/** A bell-shaped average wide enough that no single touch moves the camera. */
function steady(list: number[]) {
  const reach = Math.round(STEADY * 3 * SAMPLES);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-0.5 * ((i - reach) / (STEADY * SAMPLES)) ** 2));
  const total = weights.reduce((a, b) => a + b, 0);
  return list.map((_, i) => weights.reduce((sum, w, k) => sum + w * list[Math.min(Math.max(i + k - reach, 0), list.length - 1)], 0) / total);
}

/** Holds the widest picture needed nearby, so the zoom doesn't pump in and out. */
function widest(list: number[]) {
  const reach = Math.round(0.7 * SAMPLES);
  return list.map((_, i) => Math.max(...list.slice(Math.max(i - reach, 0), i + reach + 1)));
}

const mix = (a: P, b: P, w: number): P => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
const smooth = (v: number) => {
  const u = Math.min(Math.max(v, 0), 1);
  return u * u * (3 - 2 * u);
};
