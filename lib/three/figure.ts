import type { CompiledGoal, CompiledPlayer } from "../engine/compile";
import { RATE } from "../engine/compile";
import { BICYCLE_CONTACT, type Gesture, type Motion } from "../engine/motion";
import { planFeet, type Contact } from "./footwork";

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
  /** 1 while the player holds their shirt up in front of them. */
  shirt: number;
};

/** Figures are a little larger than life so they read on a phone. */
export const FIGURE_SCALE = 1.25;

const THIGH = 0.45;
const SHIN = 0.45;
const LEG = THIGH + SHIN;
const FOOT = 0.17;
/** How much of a jump's height the figure shows. */
const JUMP = 0.75;
const SIDES = [0, 1] as const;

/** Seconds worked out before the clip starts, so nobody begins mid-air. */
const LEAD = 0.8;

/**
 * Turns a player's track into joint positions. The feet are planned first and the
 * body rides on top of them. Everything is worked out once, then looked up while drawing.
 */
export function createFigure(goal: CompiledGoal, player: CompiledPlayer) {
  const contacts = findContacts(goal, player.data.id);
  const kicking = player.data.foot === "left" ? 0 : 1;
  const keeper = player.data.role === "keeper";
  const k = FIGURE_SCALE;
  const lead = Math.round(LEAD * RATE);
  const n = lead + Math.ceil(goal.goal.duration * RATE) + 2;
  const time = (i: number) => (i - lead) / RATE;
  const series = (f: (i: number) => number, spread = 0) => blur(Float64Array.from({ length: n }, (_, i) => f(i)), spread);

  const frames = Array.from({ length: n }, (_, i) => player.frame(Math.max(time(i), 0)));
  const start = player.frame(0);
  const soon = player.frame(0.1);

  // Step in to reach a ball that is a little too far away.
  const pull = (i: number, axis: 0 | 1) => {
    let [sum, weight] = [0, 0];
    for (const c of contacts) {
      const w = Math.exp(-(((time(i) - c.t) / (0.13 + 0.05 * c.power)) ** 2));
      if (w < 0.001) continue;
      const f = player.frame(c.t);
      const [dx, dz] = [c.at[0] - f.x, c.at[2] - f.y];
      const away = Math.hypot(dx, dz) || 1;
      sum += ((axis ? dz : dx) / away) * Math.max(0, away - 0.45 * k) * 0.75 * w;
      weight += w;
    }
    return sum / Math.max(1, weight);
  };
  const early = (i: number) => Math.min(time(i), 0) * 10;
  const x = series((i) => frames[i].x + (soon.x - start.x) * early(i) + pull(i, 0), 0.035);
  const z = series((i) => frames[i].y + (soon.y - start.y) * early(i) + pull(i, 1), 0.035);
  const yaw = series((i) => frames[i].facing, 0.05);
  const rate = (a: Float64Array, i: number, d = 5) => {
    const [l, r] = [Math.max(i - d, 0), Math.min(i + d, n - 1)];
    return ((a[r] - a[l]) / (r - l)) * RATE;
  };
  const vx = series((i) => rate(x, i));
  const vz = series((i) => rate(z, i));
  const speed = series((i) => Math.hypot(vx[i], vz[i]), 0.04);
  const run = series((i) => clamp(speed[i] / 7, 0, 1), 0.08);

  // Runners lean into cuts and into acceleration.
  const tilt = (a: number) => clamp(a / 9.8, -0.5, 0.5) * 0.42;
  const leanX = series((i) => tilt(rate(vx, i)), 0.07);
  const leanZ = series((i) => tilt(rate(vz, i)), 0.07);
  const ready = series((i) => (keeper ? 1 - clamp(speed[i] / 4, 0, 1) : 0), 0.1);

  // A jump lifts the whole body, legs included, so aim the foot that much lower.
  const aims = contacts.map((c): Contact => {
    const up = player.frame(c.t).motion.lift * JUMP * k;
    return { ...c, at: [c.at[0], c.at[1] - up, c.at[2]] };
  });
  const foot = planFeet({ start: time(0), x, z, yaw, speed }, aims, {
    scale: k,
    width: keeper ? 0.2 : 0.13,
    kicking,
    phase: hash(player.data.id),
  });

  // Ankles and toes in body lengths, measured from the point under the hips.
  const lunging: (0 | 1)[] = [];
  const legs = frames.map((f, i) => {
    const m = f.motion;
    const [fc, fs] = [Math.cos(yaw[i]), Math.sin(yaw[i])];
    const lunge = m.sliding ? 0 : m.reach;
    const outward = -fs * Math.cos(m.angle) + fc * Math.sin(m.angle) > 0 ? 1 : 0;
    // Stay on the same leg for the whole lunge.
    lunging.push(lunge > 0 && i > 0 && frames[i - 1].motion.reach > 0 ? lunging[i - 1] : outward);
    return SIDES.map((s) => {
      const p = foot(s, time(i));
      const pitch = p.pitch + 0.9 * m.lift;
      const [c, d] = [Math.cos(p.yaw), Math.sin(p.yaw)];
      let toe: V3 = [(p.x - x[i]) / k, p.y / k + 0.04, (p.z - z[i]) / k];
      let ankle: V3 = [toe[0] - c * FOOT * Math.cos(pitch), toe[1] + 0.03 + FOOT * Math.sin(pitch), toe[2] - d * FOOT * Math.cos(pitch)];
      let down = p.down;
      if (lunge > 0 && s === lunging[i]) {
        const [a, b] = [Math.cos(m.angle), Math.sin(m.angle)];
        const w = smooth(lunge);
        ankle = mix(ankle, [a * 0.78, 0.09, b * 0.78], w);
        toe = mix(toe, [a * (0.78 + FOOT), 0.12, b * (0.78 + FOOT)], w);
        down = Math.max(down, w);
      }
      return { ankle, toe, down };
    });
  });

  // The hips sit as high as the planted legs allow, and rise and fall with each step.
  const split = series((i) => {
    const [l, r] = legs[i].map((leg) => leg.ankle[0] * Math.cos(yaw[i]) + leg.ankle[2] * Math.sin(yaw[i]));
    return clamp((r - l) / 0.85, -1, 1);
  }, 0.03);
  const height = series((i) => {
    const flight = legs[i].every((leg) => leg.down < 0.5) ? 0.03 * run[i] : 0;
    let y = 0.9 - 0.06 * run[i] - 0.05 * ready[i] + flight;
    legs[i].forEach((leg) => {
      const flat = Math.min(Math.hypot(leg.ankle[0], leg.ankle[2]), LEG);
      const most = leg.ankle[1] + 0.03 + Math.sqrt((LEG * 0.97) ** 2 - Math.min(flat, LEG * 0.8) ** 2);
      if (most < y) y += (most - y) * leg.down;
    });
    return Math.max(y, 0.6);
  }, 0.03);

  const poses = frames.slice(lead).map((f, at) => {
    const i = at + lead;
    const m = f.motion;
    const [fc, fs] = [Math.cos(yaw[i]), Math.sin(yaw[i])];
    const pelvisY = height[i];
    const lean = 0.03 + 0.17 * run[i] + 0.16 * ready[i];
    const pelvis: V3 = [0, pelvisY, 0];
    const chest: V3 = [fc * lean + leanX[i], pelvisY + 0.42, fs * lean + leanZ[i]];
    const neck: V3 = [fc * lean * 1.25 + leanX[i] * 1.3, pelvisY + 0.55, fs * lean * 1.25 + leanZ[i] * 1.3];
    const head: V3 = [fc * (lean * 1.35 + 0.03) + leanX[i] * 1.45, pelvisY + 0.76, fs * (lean * 1.35 + 0.03) + leanZ[i] * 1.45];

    // Hips turn with the leading leg, shoulders and arms turn against it.
    const turned = (a: number): V3 => [-Math.sin(a), 0, Math.cos(a)];
    const hips = turned(yaw[i] - split[i] * 0.24);
    const side = turned(yaw[i] + split[i] * 0.26);
    const joints = empty(side);
    Object.assign(joints, { pelvis, chest, neck, head });

    for (const s of SIDES) {
      const sign = s ? 1 : -1;
      joints.hip[s] = [hips[0] * 0.1 * sign, pelvisY - 0.03, hips[2] * 0.1 * sign];
      joints.shoulder[s] = add(chest, [side[0] * 0.21 * sign, 0.06, side[2] * 0.21 * sign]);
      const a = -sign * split[i] * (0.35 + 0.6 * run[i]) + ready[i] * 0.35;
      const out = 0.07 + 0.05 * run[i] + 0.2 * ready[i];
      const bend = 0.25 + 1.2 * run[i] + 0.7 * ready[i];
      const along = (dir: number, len: number, wide: number): V3 => [
        fc * Math.sin(dir) * len + side[0] * wide * sign,
        -Math.cos(dir) * len,
        fs * Math.sin(dir) * len + side[2] * wide * sign,
      ];
      joints.elbow[s] = add(joints.shoulder[s], along(a, 0.27, out));
      joints.hand[s] = add(joints.elbow[s], along(a + bend, 0.25, ready[i] * 0.1));

      const leg = legs[i][s];
      const ankle = within(joints.hip[s], leg.ankle);
      joints.ankle[s] = ankle;
      joints.toe[s] = add(ankle, sub(leg.toe, leg.ankle));
      // Knees point where the body faces, and a little outwards.
      joints.knee[s] = knee(joints.hip[s], ankle, [fc + hips[0] * 0.12 * sign, 0.25, fs + hips[2] * 0.12 * sign]);
    }

    const lying = m.stretch > 0.01 ? groundPose(m) : undefined;
    const place = (a: V3, b?: V3): V3 => {
      const p = b ? mix(a, b, m.stretch) : a;
      return [x[i] + p[0] * k, (p[1] + m.lift * (m.diving ? 0.9 : JUMP)) * k, z[i] + p[2] * k];
    };
    const out = empty(lying ? unit(mix(side, lying.side, m.stretch)) : side);
    for (const name of ["pelvis", "chest", "neck", "head"] as const) out[name] = place(joints[name], lying?.[name]);
    for (const name of ["shoulder", "elbow", "hand", "hip", "knee", "ankle", "toe"] as const)
      for (const s of SIDES) out[name][s] = place(joints[name][s], lying?.[name][s]);
    gesture(out, m.arms, [fc, 0, fs], time(i));
    return out;
  });

  return function pose(t: number): Joints {
    const f = clamp(t * RATE, 0, poses.length - 1);
    const i = Math.min(Math.floor(f), poses.length - 2);
    return between(poses[i], poses[i + 1], f - i);
  };
}

function between(a: Joints, b: Joints, w: number): Joints {
  const two = (p: [V3, V3], q: [V3, V3]): [V3, V3] => [mix(p[0], q[0], w), mix(p[1], q[1], w)];
  return {
    side: unit(mix(a.side, b.side, w)),
    shirt: a.shirt + (b.shirt - a.shirt) * w,
    pelvis: mix(a.pelvis, b.pelvis, w), chest: mix(a.chest, b.chest, w), neck: mix(a.neck, b.neck, w), head: mix(a.head, b.head, w),
    shoulder: two(a.shoulder, b.shoulder), elbow: two(a.elbow, b.elbow), hand: two(a.hand, b.hand),
    hip: two(a.hip, b.hip), knee: two(a.knee, b.knee), ankle: two(a.ankle, b.ankle), toe: two(a.toe, b.toe),
  };
}

/** Rounds off sudden changes. `spread` is in seconds. */
function blur(a: Float64Array, spread: number) {
  if (!spread) return a;
  const reach = Math.ceil(spread * RATE * 2.5);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, j) => Math.exp(-0.5 * ((j - reach) / RATE / spread) ** 2));
  const total = weights.reduce((s, w) => s + w, 0);
  return a.map((_, i) => weights.reduce((s, w, j) => s + w * a[clamp(i + j - reach, 0, a.length - 1)], 0) / total);
}

/** A steady number from 0 to 2 for each player, so nobody runs in step. */
function hash(id: string) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997;
  return (h / 997) * 2;
}

/** Bodies on the ground, described as [forward, up, right] and turned to the way they go down. */
function groundPose({ ground: kind, angle, clock }: Motion): Joints {
  if (kind === "bicycle") return bicyclePose(angle, clock);
  if (kind === "backflip") return backflipPose(angle, clock);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (f: number, u: number, r: number): V3 => [c * f - s * r, u, s * f + c * r];
  const pair = (l: V3, r: V3): [V3, V3] => [at(...l), at(...r)];
  const side: V3 = [-s, 0, c];
  if (kind === "slide")
    return {
      side, shirt: 0,
      pelvis: at(0, 0.17, 0), chest: at(-0.36, 0.42, 0), neck: at(-0.45, 0.53, 0), head: at(-0.52, 0.72, 0),
      shoulder: pair([-0.4, 0.46, -0.2], [-0.4, 0.46, 0.2]),
      elbow: pair([-0.6, 0.25, -0.34], [-0.25, 0.5, 0.42]),
      hand: pair([-0.68, 0.05, -0.42], [-0.02, 0.62, 0.5]),
      hip: pair([0.02, 0.16, -0.1], [0.02, 0.16, 0.1]),
      knee: pair([0.35, 0.3, -0.2], [0.46, 0.2, 0.1]),
      ankle: pair([0.2, 0.09, -0.34], [0.9, 0.12, 0.08]),
      toe: pair([0.36, 0.08, -0.38], [0.98, 0.27, 0.08]),
    };
  if (kind === "knee-slide")
    return {
      side, shirt: 0,
      pelvis: at(-0.12, 0.47, 0), chest: at(-0.24, 0.87, 0), neck: at(-0.28, 1.0, 0), head: at(-0.32, 1.2, 0),
      shoulder: pair([-0.25, 0.93, -0.21], [-0.25, 0.93, 0.21]),
      elbow: pair([-0.2, 0.72, -0.36], [-0.2, 0.72, 0.36]),
      hand: pair([-0.02, 0.6, -0.42], [-0.02, 0.6, 0.42]),
      hip: pair([-0.11, 0.44, -0.1], [-0.11, 0.44, 0.1]),
      knee: pair([0.2, 0.08, -0.17], [0.2, 0.08, 0.17]),
      ankle: pair([-0.24, 0.09, -0.15], [-0.24, 0.09, 0.15]),
      toe: pair([-0.4, 0.04, -0.14], [-0.4, 0.04, 0.14]),
    };
  if (kind === "lie-back")
    return {
      side, shirt: 0,
      pelvis: at(0, 0.15, 0), chest: at(-0.42, 0.17, 0), neck: at(-0.55, 0.17, 0), head: at(-0.75, 0.17, 0),
      shoulder: pair([-0.47, 0.17, -0.21], [-0.47, 0.17, 0.21]),
      elbow: pair([-0.56, 0.1, -0.46], [-0.56, 0.1, 0.46]),
      hand: pair([-0.62, 0.07, -0.7], [-0.62, 0.07, 0.7]),
      hip: pair([0.03, 0.14, -0.1], [0.03, 0.14, 0.1]),
      knee: pair([0.44, 0.32, -0.16], [0.47, 0.16, 0.18]),
      ankle: pair([0.76, 0.1, -0.2], [0.91, 0.1, 0.24]),
      toe: pair([0.9, 0.18, -0.22], [0.98, 0.25, 0.27]),
    };
  const dive = kind === "dive";
  return {
    side, shirt: 0,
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

/** Arm shapes as [forward, up, outwards] from the shoulder, in body lengths: elbow, then hand. */
const ARMS: Record<Gesture, [V3, V3]> = {
  "arms-wide": [[-0.02, 0.04, 0.27], [0.03, 0.14, 0.5]],
  "arms-up": [[0.05, 0.22, 0.15], [0.07, 0.46, 0.2]],
  fist: [[0.1, 0.18, 0.17], [0.14, 0.43, 0.12]],
  hug: [[0.21, 0.0, 0.15], [0.41, 0.05, -0.03]],
  shirt: [[0.23, 0.14, 0.06], [0.43, 0.3, 0.09]],
};

/** Moves the arms into a celebration, on top of whatever the body is doing. */
function gesture(j: Joints, arms: Motion["arms"], forward: V3, t: number) {
  for (const [name, w] of Object.entries(arms) as [Gesture, number][]) {
    if (!w) continue;
    if (name === "shirt") j.shirt = w;
    for (const s of SIDES) {
      if (name === "fist" && s === 0) continue;
      const sign = s ? 1 : -1;
      const place = ([f, up, wide]: V3, pump: number): V3 =>
        [0, 1, 2].map((d) => j.shoulder[s][d] + (forward[d] * f + j.side[d] * wide * sign + (d === 1 ? up + pump : 0)) * FIGURE_SCALE) as V3;
      const pump = name === "fist" ? 0.05 * Math.sin(t * 11) : name === "arms-up" ? 0.02 * Math.sin(t * 8 + s) : 0;
      j.elbow[s] = mix(j.elbow[s], place(ARMS[name][0], pump * 0.5), w);
      j.hand[s] = mix(j.hand[s], place(ARMS[name][1], pump), w);
    }
  }
}

/**
 * An overhead kick from take-off to landing. `angle` is the way the player's
 * chest points, which is away from where the ball goes.
 */
function bicyclePose(angle: number, clock: number): Joints {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  // [forward, up, right] for: pelvis, chest, head, right knee, right ankle, left knee, left ankle, elbow, hand.
  const keys: [number, V3[]][] = [
    [0.18, [[0, 0.88, 0], [-0.16, 1.27, 0], [-0.24, 1.6, 0], [0.12, 0.5, 0.12], [-0.12, 0.14, 0.12], [0.4, 0.98, -0.12], [0.42, 0.56, -0.12], [-0.12, 1.18, 0.42], [0.06, 1.24, 0.6]]],
    [BICYCLE_CONTACT, [[0, 1.02, 0], [-0.4, 0.92, 0], [-0.72, 1.0, 0], [0.02, 1.46, 0.1], [-0.14, 1.72, 0.08], [0.42, 0.98, -0.14], [0.62, 0.6, -0.16], [-0.42, 0.7, 0.42], [-0.36, 0.5, 0.58]]],
    [0.62, [[0, 0.66, 0], [-0.4, 0.55, 0], [-0.72, 0.62, 0], [0.3, 0.98, 0.12], [0.42, 1.38, 0.1], [0.42, 0.78, -0.14], [0.76, 0.52, -0.16], [-0.42, 0.34, 0.42], [-0.4, 0.14, 0.58]]],
    [0.85, [[0, 0.17, 0], [-0.42, 0.2, 0], [-0.75, 0.27, 0], [0.4, 0.4, 0.14], [0.74, 0.62, 0.16], [0.42, 0.34, -0.14], [0.8, 0.2, -0.18], [-0.5, 0.1, 0.44], [-0.36, 0.07, 0.64]]],
    [1.25, [[0, 0.15, 0], [-0.42, 0.18, 0], [-0.74, 0.22, 0], [0.42, 0.3, 0.16], [0.72, 0.09, 0.2], [0.44, 0.16, -0.16], [0.88, 0.1, -0.2], [-0.5, 0.1, 0.44], [-0.36, 0.07, 0.64]]],
  ];
  let i = 0;
  while (i < keys.length - 2 && clock > keys[i + 1][0]) i++;
  const u = clamp((clock - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), 0, 1);
  const w = i === 0 ? u * u : i === 2 ? u : smooth(u);
  const p = keys[i][1].map((a, n) => mix(a, keys[i + 1][1][n], w));
  const at = ([f, up, r]: V3): V3 => [c * f - s * r, up, s * f + c * r];
  const both = ([f, up, r]: V3): [V3, V3] => [at([f, up, -r]), at([f, up, r])];
  const [pelvis, chest, head, rightKnee, rightAnkle, leftKnee, leftAnkle, elbow, hand] = p;
  const toe = (k: V3, a: V3): V3 => {
    const along = unit(sub(a, k));
    return add(a, [along[0] * 0.15, along[1] * 0.15, along[2] * 0.15]);
  };
  const neck = mix(chest, head, 0.42);
  return {
    side: [-s, 0, c], shirt: 0,
    pelvis: at(pelvis), chest: at(chest), neck: at(neck), head: at(head),
    shoulder: both([mix(chest, neck, 0.4)[0], mix(chest, neck, 0.4)[1], 0.21]), elbow: both(elbow), hand: both(hand),
    hip: both([pelvis[0], pelvis[1], 0.1]),
    knee: [at(leftKnee), at(rightKnee)], ankle: [at(leftAnkle), at(rightAnkle)],
    toe: [at(toe(leftKnee, leftAnkle)), at(toe(rightKnee, rightAnkle))],
  };
}

/** One backward somersault, landing on the feet. `u` runs from 0 to 1. */
function backflipPose(angle: number, u: number): Joints {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const turn = 2 * Math.PI * smooth(u);
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const tuck = Math.sin(Math.PI * u);
  const height = 0.9 + 0.55 * tuck;
  // [forward, up, right] measured from the hips, standing and tucked, then turned over backward.
  const at = (stand: V3, tucked: V3): V3 => {
    const [f, up, r] = mix(stand, tucked, tuck);
    const [f2, up2] = [f * ct - up * st, f * st + up * ct];
    return [c * f2 - s * r, height + up2, s * f2 + c * r];
  };
  const both = ([f, up, r]: V3, [f2, up2, r2]: V3): [V3, V3] => [at([f, up, -r], [f2, up2, -r2]), at([f, up, r], [f2, up2, r2])];
  return {
    side: [-s, 0, c], shirt: 0,
    pelvis: at([0, 0, 0], [0, 0, 0]), chest: at([0, 0.42, 0], [0.08, 0.41, 0]), neck: at([0, 0.55, 0], [0.12, 0.53, 0]), head: at([0, 0.75, 0], [0.2, 0.71, 0]),
    shoulder: both([0, 0.48, 0.21], [0.1, 0.47, 0.21]), elbow: both([0.05, 0.62, 0.38], [0.3, 0.3, 0.32]), hand: both([0.08, 0.86, 0.42], [0.44, 0.1, 0.24]),
    hip: both([0, -0.03, 0.1], [0, -0.03, 0.1]), knee: both([0.04, -0.42, 0.12], [0.38, 0.1, 0.13]),
    ankle: both([-0.02, -0.81, 0.12], [0.3, -0.3, 0.12]), toe: both([0.14, -0.86, 0.13], [0.42, -0.38, 0.12]),
  };
}

/** Above this the ball is met with the head, or by an overhead kick. */
const HIGHEST_KICK = 1.3;

/** Every moment this player's foot meets the ball. */
function findContacts(goal: CompiledGoal, id: string): Contact[] {
  const out: Contact[] = [];
  const push = (t: number, power: number) => {
    // Read the ball just after the touch, so the leg swings the way the ball leaves.
    const a = goal.ball(t);
    if (a.z > HIGHEST_KICK) return;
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

/** Keeps an ankle in reach. The last bit eases off, so the knee never snaps straight. */
function within(from: V3, to: V3): V3 {
  const d = sub(to, from);
  const len = Math.hypot(...d);
  const [soft, most] = [LEG * 0.93, LEG * 0.992];
  if (len <= soft) return to;
  const reach = soft + (most - soft) * (1 - Math.exp(-(len - soft) / (most - soft)));
  return [from[0] + (d[0] * reach) / len, from[1] + (d[1] * reach) / len, from[2] + (d[2] * reach) / len];
}

function empty(side: V3): Joints {
  const o = (): V3 => [0, 0, 0];
  const two = (): [V3, V3] => [o(), o()];
  return {
    side, shirt: 0, pelvis: o(), chest: o(), neck: o(), head: o(),
    shoulder: two(), elbow: two(), hand: two(), hip: two(), knee: two(), ankle: two(), toe: two(),
  };
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mix = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const smooth = (u: number) => u * u * (3 - 2 * u);
function unit(a: V3): V3 {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
