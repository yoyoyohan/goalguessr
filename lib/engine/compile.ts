import type { Goal, GoalPlayer } from "../goals/schema";
import { buildBall } from "./ball";
import { DEFAULT_DURATION, isGesture, motionAt, type Motion } from "./motion";
import { buildPath, buildValue } from "./track";

/** Samples per second. Everything is worked out once, then looked up while drawing. */
export const RATE = 120;

export type PlayerFrame = { x: number; y: number; facing: number; speed: number; stride: number; motion: Motion };

export type CompiledPlayer = {
  data: GoalPlayer;
  /** Exact position from the goal file. Used by the checks. */
  position: (t: number) => { x: number; y: number };
  /** Position plus body language. Used for drawing. */
  frame: (t: number) => PlayerFrame;
};

export type CompiledGoal = ReturnType<typeof compileGoal>;

export function compileGoal(goal: Goal) {
  const ball = buildBall(goal);
  const count = Math.ceil(goal.duration * RATE) + 1;
  const players = goal.players.map((p, i) => compilePlayer(p, i, count, ball, goal.celebration !== undefined));
  const cam = goal.camera;
  const camX = buildValue(cam.map((k) => ({ t: k.t, v: k.x ?? 34 })));
  const camY = buildValue(cam.map((k) => ({ t: k.t, v: k.y })));
  const camZoom = buildValue(cam.map((k) => ({ t: k.t, v: k.zoom })));
  return {
    goal,
    ball: ball.at,
    touches: ball.touches,
    goalTime: ball.goalTime,
    players,
    camera: (t: number) => ({ x: camX(t), y: camY(t), zoom: camZoom(t) }),
  };
}

function compilePlayer(
  data: GoalPlayer,
  index: number,
  count: number,
  ball: ReturnType<typeof buildBall>,
  celebrates: boolean,
): CompiledPlayer {
  const position = buildPath(data.path);
  const facing = new Float32Array(count);
  const speed = new Float32Array(count);
  const stride = new Float32Array(count);
  const events = data.events ?? [];
  const phase = index * 1.7;

  let angle = 0;
  let distance = 0;
  for (let i = 0; i < count; i++) {
    const t = i / RATE;
    const p = position(t);
    const next = position(t + 0.04);
    const prev = position(t - 0.04);
    const vx = (next.x - prev.x) / 0.08;
    const vy = (next.y - prev.y) / 0.08;
    const v = Math.hypot(vx, vy);
    const b = ball.at(Math.min(t, ball.goalTime));
    const toBall = Math.atan2(b.y - p.y, b.x - p.x);
    // People run where they are going, and watch the ball when they are not running.
    const watchBelow = data.role === "keeper" ? 5.5 : data.side === "defend" ? 3 : 1.4;
    // Once the ball is in, nobody cares about it. They face each other, or the crowd.
    const facingTo = events.find((e) => e.towards && isGesture(e.type) && t >= e.t && t <= e.t + (e.duration ?? DEFAULT_DURATION[e.type]))?.towards;
    const after = celebrates && t > ball.goalTime + 0.3;
    const standing = facingTo ? Math.atan2(facingTo[1] - p.y, facingTo[0] - p.x) : after ? angle : toBall;
    const face = data.faces?.find((s) => t >= s.from && t <= s.to);
    const set = face && (face.at === "ball" ? toBall : ((face.at - 90) * Math.PI) / 180);
    const target = set ?? (v > (after ? 1.4 : watchBelow) ? Math.atan2(vy, vx) : standing);

    const turn = events.find((e) => e.type === "turn" && t >= e.t && t <= e.t + (e.duration ?? DEFAULT_DURATION.turn));
    if (i === 0) angle = target;
    else if (turn) {
      const goalAngle = turn.towards ? Math.atan2(turn.towards[1] - p.y, turn.towards[0] - p.x) : target;
      let gap = wrap(goalAngle - angle);
      if (turn.spin === "clockwise" && gap < -0.3) gap += Math.PI * 2;
      if (turn.spin === "anticlockwise" && gap > 0.3) gap -= Math.PI * 2;
      const left = Math.max(turn.t + (turn.duration ?? DEFAULT_DURATION.turn) - t, 1 / RATE);
      angle += gap * Math.min(1, 1 / (left * RATE));
    } else {
      const step = wrap(target - angle) * (1 - Math.exp(-14 / RATE));
      const max = 11 / RATE;
      angle += Math.min(Math.max(step, -max), max);
    }
    distance += v / RATE;
    facing[i] = angle;
    speed[i] = v;
    stride[i] = distance;
  }

  const look = (a: Float32Array, t: number) => {
    const f = Math.min(Math.max(t * RATE, 0), count - 1);
    const i = Math.min(Math.floor(f), count - 2);
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  };

  return {
    data,
    position,
    frame(t) {
      // Without a celebration everyone eases to a stop once the ball is in, and the picture holds.
      const over = celebrates ? 0 : t - ball.goalTime;
      const pt = over > 0 ? ball.goalTime + 0.35 * (1 - Math.exp(-over / 0.35)) : t;
      const p = position(pt);
      const v = look(speed, pt);
      const f = look(facing, pt);
      const motion = motionAt(events, pt, p.x, p.y, f);
      // Nobody is ever a frozen dot: standing players shift their weight.
      const idle = 0.07 * Math.max(0, 1 - v / 1.5) * (1 - motion.stretch);
      return {
        x: p.x + Math.cos(motion.angle) * motion.sway + idle * Math.sin(pt * 2.6 + phase),
        y: p.y + Math.sin(motion.angle) * motion.sway + idle * Math.cos(pt * 2.1 + phase * 2),
        facing: f,
        speed: over > 0 ? v * Math.exp(-over / 0.2) : v,
        stride: look(stride, pt),
        motion,
      };
    },
  };
}

function wrap(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
