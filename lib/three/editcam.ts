import type { CompiledGoal } from "../engine/compile";
import { PITCH } from "../engine/pitch";
import { type Camera, finisher } from "../game/edit";
import type { V3 } from "./figure";
import type { Shot } from "./scene";

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const mix = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

/**
 * Low cameras for the highlight replay, placed from the goal's own data. Nothing for "party",
 * which uses the normal celebration camera.
 */
export function createEditCamera(goal: CompiledGoal) {
  const strike = goal.goal.strikeTime;
  const spot = goal.ball(strike);
  const id = finisher(goal.goal);
  const scorer = goal.players.find((p) => p.data.id === id);
  const body = scorer?.position(strike) ?? { x: spot.x, y: spot.y };
  // From the near touchline, so the rest of the pitch is behind the action.
  const side = spot.x >= PITCH.centreX ? 1 : -1;
  const [ax, az] = [spot.x - PITCH.centreX, spot.y + 1];
  const far = Math.hypot(ax, az) || 1;
  const away = [ax / far, az / far];

  /** Which way the close-up stands from the strike, seen from above. */
  const closeUp = (s: number): [number, number] => [away[1] * s * 0.9 + away[0] * 0.45, -away[0] * s * 0.9 + away[1] * 0.45];
  /** How far the ball shows beside the scorer from there. */
  const beside = ([x, z]: [number, number]) => Math.abs((spot.x - body.x) * z - (spot.y - body.y) * x) / Math.hypot(x, z);
  let close = closeUp(side);
  const behind = (spot.x - body.x) * close[0] + (spot.y - body.y) * close[1] < 0;
  // The scorer's head would hide a header from this side, so film it from the other one.
  if (spot.z > 1.2 && behind && beside(close) < 0.5 && beside(closeUp(-side)) > beside(close)) close = closeUp(-side);

  /** Between the scorer and the ball, without the wobble of each touch. */
  const middle = (t: number): V3 => {
    let [x, z] = [0, 0];
    for (let i = -4; i <= 4; i++) {
      const at = clamp(t + i * 0.12, 0, goal.goalTime);
      const b = goal.ball(at);
      const p = scorer?.position(at) ?? { x: b.x, y: b.y };
      // While a long pass is on its way, stay with the run rather than the empty grass under the ball.
      const near = 0.5 + 0.4 * clamp((Math.hypot(p.x - b.x, p.y - b.y) - 5) / 8, 0, 1);
      x += b.x + (p.x - b.x) * near;
      z += b.y + (p.y - b.y) * near;
    }
    return [x / 9, 0.9, z / 9];
  };

  return (camera: Camera, t: number, u: number, aspect: number): Shot | undefined => {
    // A phone held upright sees less from side to side, so stand further back.
    const back = aspect < 1 ? 1.45 : 1;
    const b = goal.ball(t);
    const ball: V3 = [b.x, b.z + 0.2, b.y];
    if (camera === "run") {
      const m = middle(t);
      return { eye: [m[0] + side * (9.5 - 1.5 * u) * back, 2.4, m[2] + 4.5], look: m, lens: 40 };
    }
    if (camera === "low") {
      const eye: V3 = [spot.x + away[0] * 6.5 * back - away[1] * 2 * side, 1.5, spot.y + away[1] * 6.5 * back + away[0] * 2 * side];
      return { eye, look: mix(middle(t), [PITCH.centreX, 1.4, 0], 0.35), lens: 42 };
    }
    if (camera === "tight") {
      const reach = (4.6 - 0.7 * u) * (back > 1 ? 1.6 : 1);
      return { eye: [spot.x + close[0] * reach, 0.7, spot.y + close[1] * reach], look: [(spot.x + body.x) / 2, 0.95 + clamp(b.z, 0, 2) * 0.4, (spot.y + body.y) / 2], lens: 40 };
    }
    if (camera === "flight") {
      const eye: V3 = [spot.x + away[0] * 5 * back - away[1] * 1.6 * side, 1.9, spot.y + away[1] * 5 * back + away[0] * 1.6 * side];
      return { eye, look: mix(ball, [PITCH.centreX, 1.3, 0], 0.35), lens: 44 };
    }
    if (camera === "net") {
      const end = goal.ball(goal.goalTime);
      return { eye: [clamp(end.x - Math.sign(end.x - PITCH.centreX || 1) * 3.2, 29, 39), 1.9, -4], look: mix(ball, [end.x, 1.1, 2], 0.45), lens: aspect < 1 ? 68 : 56 };
    }
    return undefined;
  };
}
