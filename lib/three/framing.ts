import type { CompiledGoal } from "../engine/compile";
import { PITCH } from "../engine/pitch";

/** Radians. turn 0 looks from behind the attack, tilt 0 is ground level. */
export type Angle = { turn: number; tilt: number };

type P = [number, number];

/** The picture never gets tighter than this, in metres across. */
const TIGHTEST = 12;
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
  const turn = Math.atan2(b.x - PITCH.centreX, b.y + 3);
  return { turn: Math.abs(turn) < 0.3 ? -0.22 : Math.min(Math.max(turn, -0.8), 0.8), tilt: 0.56 };
}

/**
 * Works out the camera for any moment, so nobody has to set it by hand. The ball
 * and whoever is on it are always in the picture, and the goal comes in as the
 * chance gets close. Averaging over about a second keeps it steady.
 */
export function createFraming(goal: CompiledGoal) {
  const segments = goal.goal.ball;
  const strike = goal.goal.strikeTime;
  const place = (id: string | undefined, t: number): P | undefined => {
    const p = goal.players.find((q) => q.data.id === id)?.position(t);
    return p && [p.x, p.y];
  };
  const setPiece = segments[0].type === "loose";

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

  return function framing(t: number, angle: Angle, aspect: number) {
    const [c, s] = [Math.cos(angle.turn), Math.sin(angle.turn)];
    const flatten = Math.sin(angle.tilt);
    let [x, z, span, sum] = [0, 0, 0, 0];
    for (let i = -6; i <= 6; i++) {
      const w = Math.exp(-((i / 4) ** 2));
      let [l, r, near, far] = [Infinity, -Infinity, -Infinity, Infinity];
      for (const [px, pz] of wanted(t + 0.15 + i * 0.1)) {
        // Sideways and towards the camera, as the camera sees them.
        const across = px * c - pz * s;
        const toward = px * s + pz * c;
        [l, r, near, far] = [Math.min(l, across), Math.max(r, across), Math.max(near, toward), Math.min(far, toward)];
      }
      const across = (l + r) / 2;
      const toward = (near + far) / 2;
      x += (across * c + toward * s) * w;
      z += (-across * s + toward * c) * w;
      // Things nearer the camera look bigger, so deep pictures need extra room.
      const deep = near - far;
      span += Math.max(TIGHTEST, (r - l) * 1.14 + 4 + deep * 0.12, (deep * flatten + 4.5) * aspect * 1.3) * w;
      sum += w;
    }
    return { x: x / sum, z: z / sum, span: span / sum };
  };
}

const mix = (a: P, b: P, w: number): P => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
const smooth = (v: number) => {
  const u = Math.min(Math.max(v, 0), 1);
  return u * u * (3 - 2 * u);
};
