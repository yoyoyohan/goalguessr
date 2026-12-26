import type { CompiledGoal, CompiledPlayer } from "../engine/compile";
import { strideLength } from "../engine/compile";

/** x across the pitch, y up, z along the pitch. Metres. */
export type V3 = [number, number, number];

export type Joints = {
  pelvis: V3;
  chest: V3;
  neck: V3;
  head: V3;
  shoulder: [V3, V3];
  elbow: [V3, V3];
  hand: [V3, V3];
  hip: [V3, V3];
  knee: [V3, V3];
  ankle: [V3, V3];
  toe: [V3, V3];
  /** Unit vector from the left shoulder to the right. */
  side: V3;
};

/** Figures are a little larger than life so they read on a phone. */
export const FIGURE_SCALE = 1.25;

const THIGH = 0.45;
const SHIN = 0.45;
const SIDES = [0, 1] as const;

type Contact = { t: number; at: V3; dir: [number, number]; power: number };

/** Turns a player's track into joint positions. The feet meet the ball when the data says so. */
export function createFigure(goal: CompiledGoal, player: CompiledPlayer) {
  const contacts = findContacts(goal, player.data.id);
  const kicking = player.data.foot === "left" ? 0 : 1;
  const keeper = player.data.role === "keeper";
  const k = FIGURE_SCALE;

  return function pose(t: number): Joints {
    const f = player.frame(t);
    const m = f.motion;
    const before = player.frame(Math.max(0, t - 0.1));
    const after = player.frame(t + 0.1);
    const vx = (after.x - before.x) / 0.2;
    const vz = (after.y - before.y) / 0.2;
    const v = Math.min(f.speed, Math.hypot(vx, vz) + 0.01);
    const run = clamp(v / 6.5, 0, 1);
    const go = v > 0.25 ? Math.atan2(vz, vx) : f.facing;

    // Runners lean into cuts and into acceleration.
    const tilt = (a: number) => clamp(a / 9.8, -0.4, 0.4) * 0.42;
    const leanX = tilt((after.x - 2 * f.x + before.x) / 0.01);
    const leanZ = tilt((after.y - 2 * f.y + before.y) / 0.01);

    let [rx, rz] = [f.x, f.y];
    let drop = 0.05 * run + 0.03;
    const [fc, fs] = [Math.cos(f.facing), Math.sin(f.facing)];
    const [gc, gs] = [Math.cos(go), Math.sin(go)];

    // Feet in metres from the body, before any kick.
    const duty = 0.62 - 0.27 * run;
    const reach = (strideLength(v) * duty * clamp(v / 1.2, 0, 1)) / 2 / k;
    const feet = SIDES.map((s) => {
      const u = fract(f.gait / (Math.PI * 2) + s * 0.5);
      const stance = u < duty;
      const w = stance ? u / duty : (u - duty) / (1 - duty);
      const along = stance ? reach * (1 - 2 * w) : -reach * Math.cos(Math.PI * w);
      const up = stance ? 0 : (0.1 + 0.34 * run) * Math.sin(Math.PI * Math.pow(w, 0.75)) * clamp(v, 0, 1);
      const wide = (s ? 1 : -1) * (0.13 - 0.05 * run + (keeper && run < 0.4 ? 0.1 : 0));
      return { p: [gc * along - fs * wide, 0.07 + up, gs * along + fc * wide] as V3, point: stance ? 0 : 0.7 * run * (1 - w) };
    });

    // Reach for the ball around each touch.
    let twist = 0;
    for (const c of contacts) {
      const back = 0.14 + 0.2 * c.power;
      const u = t < c.t ? (t - c.t) / back : (t - c.t) / (0.14 + 0.24 * c.power);
      if (u < -1 || u > 1) continue;
      const w = smooth(1 - Math.abs(u)) ** 0.5;
      const swing = Math.sin(Math.PI * u) * (0.15 + 0.6 * c.power);
      const [bx, bz] = [(c.at[0] - rx) / k, (c.at[2] - rz) / k];
      const away = Math.hypot(bx, bz) || 1;
      const step = Math.max(0, away - 0.42) * w * 0.7;
      rx += (bx / away) * step * k;
      rz += (bz / away) * step * k;
      const target: V3 = [
        (c.at[0] - rx) / k - c.dir[0] * 0.16 + c.dir[0] * swing,
        Math.max(0.09, c.at[1] / k) + Math.abs(swing) * (u < 0 ? 0.55 : 0.75),
        (c.at[2] - rz) / k - c.dir[1] * 0.16 + c.dir[1] * swing,
      ];
      feet[kicking].p = mix(feet[kicking].p, target, w);
      feet[kicking].point *= 1 - w;
      drop += 0.05 * w;
      twist = swing * w;
    }

    if (m.reach > 0.02 && !m.sliding) {
      const [c, s] = [Math.cos(m.angle), Math.sin(m.angle)];
      const leg = -fs * c + fc * s > 0 ? 1 : 0;
      feet[leg].p = mix(feet[leg].p, [c * 0.85, 0.1, s * 0.85], m.reach);
      drop += 0.2 * m.reach;
    }

    const bob = 0.035 * run * Math.cos(f.gait * 2);
    const pelvisY = 0.93 - drop + bob;
    const lean = 0.03 + 0.15 * run + (keeper && run < 0.4 ? 0.16 : 0);
    const pelvis: V3 = [0, pelvisY, 0];
    const chest: V3 = [fc * lean + leanX, pelvisY + 0.42, fs * lean + leanZ];
    const neck: V3 = [fc * lean * 1.25 + leanX * 1.3, pelvisY + 0.55, fs * lean * 1.25 + leanZ * 1.3];
    const head: V3 = [fc * (lean * 1.35 + 0.03) + leanX * 1.45, pelvisY + 0.76, fs * (lean * 1.35 + 0.03) + leanZ * 1.45];

    const armSwing = Math.cos(f.gait) * run;
    const turn = f.facing + armSwing * 0.18 + twist * 0.35 * (kicking ? -1 : 1);
    const side: V3 = [-Math.sin(turn), 0, Math.cos(turn)];
    const joints = empty(side);
    Object.assign(joints, { pelvis, chest, neck, head });

    for (const s of SIDES) {
      const sign = s ? 1 : -1;
      joints.hip[s] = [-fs * 0.1 * sign, pelvisY - 0.03, fc * 0.1 * sign];
      joints.shoulder[s] = add(chest, [side[0] * 0.21 * sign, 0.06, side[2] * 0.21 * sign]);
      // Arms swing against the legs. Keepers hold them wide and ready.
      const ready = keeper ? 1 - clamp(v / 4, 0, 1) : 0;
      const a = (s ? 1 : -1) * armSwing * 0.95 + ready * 0.35;
      const out = 0.07 + 0.05 * run + 0.2 * ready + 0.25 * Math.abs(twist);
      const bend = 0.25 + 1.25 * run + 0.7 * ready;
      const along = (dir: number, len: number, wide: number): V3 => [
        fc * Math.sin(dir) * len + side[0] * wide * sign,
        -Math.cos(dir) * len,
        fs * Math.sin(dir) * len + side[2] * wide * sign,
      ];
      joints.elbow[s] = add(joints.shoulder[s], along(a, 0.27, out));
      joints.hand[s] = add(joints.elbow[s], along(a + bend, 0.25, ready * 0.1));

      const ankle = within(joints.hip[s], feet[s].p, (THIGH + SHIN) * 0.985);
      joints.ankle[s] = ankle;
      joints.knee[s] = knee(joints.hip[s], ankle, [fc, 0.15, fs]);
      const p = feet[s].point;
      joints.toe[s] = add(ankle, [fc * 0.17 * Math.cos(p), -0.03 - 0.17 * Math.sin(p), fs * 0.17 * Math.cos(p)]);
    }

    const lying = m.stretch > 0.01 ? groundPose(m.diving ? "dive" : m.sliding ? "slide" : "fall", m.angle) : undefined;
    const place = (a: V3, b?: V3): V3 => {
      const p = b ? mix(a, b, m.stretch) : a;
      return [rx + p[0] * k, (p[1] + m.lift * (m.diving ? 0.9 : 0.75)) * k, rz + p[2] * k];
    };
    const out = empty(lying ? unit(mix(side, lying.side, m.stretch)) : side);
    for (const name of ["pelvis", "chest", "neck", "head"] as const) out[name] = place(joints[name], lying?.[name]);
    for (const name of ["shoulder", "elbow", "hand", "hip", "knee", "ankle", "toe"] as const)
      for (const s of SIDES) out[name][s] = place(joints[name][s], lying?.[name][s]);
    return out;
  };
}

/** Bodies on the ground, described as [forward, up, right] and turned to the way they go down. */
function groundPose(kind: "slide" | "fall" | "dive", angle: number): Joints {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (f: number, u: number, r: number): V3 => [c * f - s * r, u, s * f + c * r];
  const pair = (l: V3, r: V3): [V3, V3] => [at(...l), at(...r)];
  const side: V3 = [-s, 0, c];
  if (kind === "slide")
    return {
      side,
      pelvis: at(0, 0.17, 0), chest: at(-0.36, 0.42, 0), neck: at(-0.45, 0.53, 0), head: at(-0.52, 0.72, 0),
      shoulder: pair([-0.4, 0.46, -0.2], [-0.4, 0.46, 0.2]),
      elbow: pair([-0.6, 0.25, -0.34], [-0.25, 0.5, 0.42]),
      hand: pair([-0.68, 0.05, -0.42], [-0.02, 0.62, 0.5]),
      hip: pair([0.02, 0.16, -0.1], [0.02, 0.16, 0.1]),
      knee: pair([0.35, 0.3, -0.2], [0.46, 0.2, 0.1]),
      ankle: pair([0.2, 0.09, -0.34], [0.9, 0.12, 0.08]),
      toe: pair([0.36, 0.08, -0.38], [0.98, 0.27, 0.08]),
    };
  const dive = kind === "dive";
  return {
    side,
    pelvis: at(0, 0.16, 0), chest: at(0.42, 0.2, 0), neck: at(0.55, 0.23, 0), head: at(0.75, 0.27, 0),
    shoulder: pair([0.48, 0.2, -0.2], [0.48, 0.2, 0.2]),
    elbow: dive ? pair([0.78, 0.2, -0.24], [0.78, 0.3, 0.2]) : pair([0.62, 0.1, -0.42], [0.62, 0.1, 0.42]),
    hand: dive ? pair([1.05, 0.14, -0.14], [1.05, 0.32, 0.12]) : pair([0.84, 0.06, -0.36], [0.84, 0.06, 0.36]),
    hip: pair([-0.03, 0.15, -0.1], [-0.03, 0.15, 0.1]),
    knee: pair([-0.45, 0.13, -0.14], [-0.4, 0.17, 0.2]),
    ankle: pair([-0.88, 0.1, -0.12], [-0.72, 0.28, 0.26]),
    toe: pair([-1.04, 0.05, -0.12], [-0.86, 0.36, 0.28]),
  };
}

/** Every moment this player's foot meets the ball. */
function findContacts(goal: CompiledGoal, id: string): Contact[] {
  const out: Contact[] = [];
  const push = (t: number, power: number) => {
    // Read the ball just after the touch, so the leg swings the way the ball leaves.
    const a = goal.ball(t);
    const b = goal.ball(t + 0.05);
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    out.push({ t, at: [a.x, a.z, a.y], dir: [(b.x - a.x) / d, (b.y - a.y) / d], power });
  };
  goal.goal.ball.forEach((s, i, all) => {
    const previous = all[i - 1];
    if (s.type === "dribble") {
      if (s.player === id) for (const k of s.touches) push(k.t, 0.15);
      return;
    }
    const hitter = s.player ?? (previous?.type === "dribble" ? previous.player : previous?.receiver);
    if (hitter === id && s.type !== "loose") push(s.from, s.type === "shot" ? 1 : (s.height ?? 0) > 2 ? 0.8 : 0.35);
  });
  return out;
}

function knee(hip: V3, ankle: V3, forward: V3): V3 {
  const d = sub(ankle, hip);
  const len = Math.hypot(...d) || 1e-6;
  const axis: V3 = [d[0] / len, d[1] / len, d[2] / len];
  const dot = axis[0] * forward[0] + axis[1] * forward[1] + axis[2] * forward[2];
  const bend = unit([forward[0] - axis[0] * dot, forward[1] - axis[1] * dot, forward[2] - axis[2] * dot]);
  const h = Math.sqrt(Math.max(0, THIGH * SHIN - (len / 2) ** 2));
  return [hip[0] + d[0] / 2 + bend[0] * h, hip[1] + d[1] / 2 + bend[1] * h, hip[2] + d[2] / 2 + bend[2] * h];
}

function within(from: V3, to: V3, max: number): V3 {
  const d = sub(to, from);
  const len = Math.hypot(...d);
  return len <= max ? to : [from[0] + (d[0] * max) / len, from[1] + (d[1] * max) / len, from[2] + (d[2] * max) / len];
}

function empty(side: V3): Joints {
  const o = (): V3 => [0, 0, 0];
  const two = (): [V3, V3] => [o(), o()];
  return {
    side, pelvis: o(), chest: o(), neck: o(), head: o(),
    shoulder: two(), elbow: two(), hand: two(), hip: two(), knee: two(), ankle: two(), toe: two(),
  };
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mix = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const fract = (v: number) => v - Math.floor(v);
const smooth = (u: number) => u * u * (3 - 2 * u);
function unit(a: V3): V3 {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
