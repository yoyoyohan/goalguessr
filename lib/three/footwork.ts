import { RATE } from "../engine/compile";

/**
 * Decides where and when each foot lands. A foot that is down stays put on the
 * grass until it lifts, and steps are timed so a foot is swinging through
 * whenever the data says the player touches the ball.
 */

/** A moment the player's foot meets the ball. Positions are [x, up, z] in metres. */
export type Contact = { t: number; at: [number, number, number]; dir: [number, number]; power: number };

/** The body's path, sampled at RATE. Index 0 is `start` seconds. */
export type Track = { start: number; x: Float64Array; z: Float64Array; yaw: Float64Array; speed: Float64Array };

export type Foot = {
  /** The ball of the foot. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Heel lift in radians. Negative is toes up. */
  pitch: number;
  /** 1 while the foot carries weight. */
  down: number;
};

type Step = { land: number; lift: number; x: number; z: number; yaw: number; speed: number; contact?: Contact };

/** Metres covered by a left and a right step together. */
const strideLength = (speed: number) => 1.3 + 0.28 * speed;
const effort = (speed: number) => ease(speed / 7);
/** Share of a stride that one foot spends on the ground. Under half means both feet leave it. */
const duty = (speed: number) => 0.62 - 0.33 * effort(speed);

/** A time when a foot must land. Without a contact it is the standing foot before a kick. */
type Anchor = { t: number; contact?: Contact };

const LONGEST_SWING = 0.44;
const SHORTEST_SWING = 0.2;
const QUICKEST_STEP = 0.15;

export function planFeet(track: Track, contacts: Contact[], options: { scale: number; width: number; kicking: 0 | 1; phase: number }) {
  const { scale, kicking } = options;
  const n = track.x.length;
  const end = track.start + (n - 1) / RATE;
  const read = (a: Float64Array, t: number) => {
    const f = Math.min(Math.max((t - track.start) * RATE, 0), n - 1);
    const i = Math.min(Math.floor(f), n - 2);
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  };

  // How many steps a runner would naturally have taken by each moment.
  const natural = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const v = track.speed[i];
    natural[i] = natural[i - 1] + ((2 * v) / strideLength(v) / RATE) * ease((v - 0.2) / 0.4);
  }

  // The kicking foot lands just after each touch, later for a big swing. Before a
  // real kick the other foot plants beside the ball.
  const anchors: Anchor[] = [];
  for (const contact of contacts) {
    const t = contact.t + 0.07 + 0.2 * contact.power;
    const last = anchors[anchors.length - 1];
    if (last && t - last.t < QUICKEST_STEP) {
      if (contact.power <= (last.contact?.power ?? 1)) continue;
      anchors.pop();
    }
    const plant = contact.t - 0.06 - 0.06 * contact.power;
    if (contact.power > 0.3 && plant - (anchors[anchors.length - 1]?.t ?? track.start) > 1.5 * QUICKEST_STEP)
      anchors.push({ t: plant });
    anchors.push({ t, contact });
  }
  const { feet, counts } = chooseFeet(anchors, (t) => read(natural, t), kicking);

  // Steps taken by each moment, stretched so touches fall on whole steps.
  const steps = (t: number) => {
    if (!anchors.length) return read(natural, t) + options.phase;
    let i = anchors.findIndex((a) => a.t > t);
    if (i === 0) return read(natural, t) - read(natural, anchors[0].t);
    if (i < 0) i = anchors.length;
    let base = 0;
    for (let j = 1; j < i; j++) base += counts[j];
    const a = anchors[i - 1].t;
    if (i === anchors.length) return base + read(natural, t) - read(natural, a);
    const b = anchors[i].t;
    const pace = (s: number) => read(natural, s) + 0.4 * s;
    return base + (counts[i] * (pace(t) - pace(a))) / (pace(b) - pace(a));
  };

  const landings: number[] = [];
  let first = 0;
  {
    let before = steps(track.start);
    first = Math.floor(before) + 1;
    for (let i = 1; i < n; i++) {
      const t = track.start + i / RATE;
      const now = steps(t);
      while (first + landings.length <= now + 1e-9) {
        const u = (first + landings.length - before) / Math.max(now - before, 1e-9);
        landings.push(t - (1 - Math.min(Math.max(u, 0), 1)) / RATE);
      }
      before = now;
    }
  }

  const home = (side: number, t: number, spread = 1) => {
    const yaw = read(track.yaw, t);
    const wide = (side ? 1 : -1) * options.width * spread * scale;
    return { x: read(track.x, t) - Math.sin(yaw) * wide, z: read(track.z, t) + Math.cos(yaw) * wide, yaw };
  };

  const plan: [Step[], Step[]] = [[], []];
  for (const side of [0, 1] as const) {
    plan[side].push({ land: track.start - 1, lift: Infinity, ...home(side, track.start), speed: 0 });
  }
  landings.forEach((land, i) => {
    const side = ((((first + i + (feet[0] ?? 0)) % 2) + 2) % 2) as 0 | 1;
    const speed = read(track.speed, land);
    const contact = anchors.find((a) => Math.abs(a.t - land) < 1.5 / RATE)?.contact;
    const previous = plan[side][plan[side].length - 1];
    // Leave the ground when a natural stride would, but never hang in the air.
    const stride = land - (landings[i - 2] ?? land - 0.6);
    let lift = land - Math.min(Math.max(stride * (1 - duty(previous.speed || speed)), SHORTEST_SWING), LONGEST_SWING);
    if (contact) lift = Math.min(lift, contact.t - 0.1 - 0.2 * contact.power);
    previous.lift = Math.max(lift, previous.land + 0.05);
    plan[side].push({ land, lift: Infinity, x: 0, z: 0, yaw: 0, speed, contact });
  });
  for (const side of [0, 1] as const)
    for (const s of plan[side].slice(1)) {
      // Land ahead by just enough for the body to pass over the foot halfway through.
      const middle = s.land + Math.min((s.lift - s.land) / 2, 0.24);
      Object.assign(s, home(side, middle, 1 - 0.45 * effort(s.speed)));
    }
  shuffle(plan, home, scale, Math.max(track.start, 0), end);

  return (side: 0 | 1, t: number): Foot => {
    const list = plan[side];
    let i = list.length - 1;
    while (i > 0 && list[i].land > t) i--;
    const a = list[i];
    const b = list[i + 1];
    const step = b ? Math.hypot(b.x - a.x, b.z - a.z) / scale : 0;
    const push = b ? (0.2 + 0.65 * effort(a.speed)) * ease(step / 0.8) : 0;
    if (!b || t <= a.lift) {
      // Roll from heel to toe.
      const strike = i ? strikePitch(a.speed) * (1 - ease((t - a.land) / 0.07)) : 0;
      const stance = Math.min(a.lift - a.land, 0.5);
      const heel = b ? push * ease((t - (a.lift - stance * 0.55)) / (stance * 0.55)) : 0;
      return { x: a.x, y: 0, z: a.z, yaw: a.yaw, pitch: strike + heel, down: 1 };
    }
    const time = b.land - a.lift;
    const swing = (u: number) => {
      const run = effort(Math.max(b.speed, a.speed));
      const s = u * u * (3 - 2 * u);
      const height = (0.07 + 0.36 * run) * ease(step / 0.9 + 0.25) * Math.sin(Math.PI * u ** 0.8) ** 1.4;
      return [a.x + (b.x - a.x) * s, height * scale, a.z + (b.z - a.z) * s];
    };
    const u = (t - a.lift) / time;
    const at = swing(u);
    const run = effort(Math.max(b.speed, a.speed));
    let pitch = curve([0, 0.35, 0.8, 1], [push, 0.25 + 0.85 * run * ease(step), 0.1 * run, strikePitch(b.speed)], u);

    const c = b.contact;
    if (c) {
      const hit = (c.t - a.lift) / time;
      const through = swing(hit);
      const reach = [
        c.at[0] - c.dir[0] * 0.1 * scale - through[0],
        Math.max(0.04 * scale, c.at[1]) - through[1],
        c.at[2] - c.dir[1] * 0.1 * scale - through[2],
      ];
      const big = c.power * scale;
      const back = [-c.dir[0] * 0.42 * big, 0.3 * big, -c.dir[1] * 0.42 * big];
      const after = [c.dir[0] * 0.5 * big, 0.45 * big, c.dir[1] * 0.5 * big];
      const keys = [0, hit * 0.5, hit, hit + (1 - hit) * 0.45, 1];
      for (const d of [0, 1, 2])
        at[d] += curve(keys, [0, reach[d] * 0.45 + back[d], reach[d], reach[d] * 0.55 + after[d], 0], u);
      at[1] = Math.max(at[1], 0);
      // Lock the ankle through the ball.
      pitch += (0.35 * c.power - pitch) * Math.exp(-(((t - c.t) / 0.07) ** 2)) * 0.8;
    }
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: at[0], y: at[1], z: at[2], yaw: a.yaw + turn * ease(u), pitch, down: 1 - ease(Math.min(u, 1 - u) * 6) };
  };
}

/** Walkers land on the heel, sprinters nearly flat. */
const strikePitch = (speed: number) => -0.3 * ease(speed / 1.5) * (1 - 0.8 * effort(speed));

/**
 * Picks the foot for each touch and how many steps come between touches. Shots
 * and passes use the stronger foot. Small touches may use either.
 */
function chooseFeet(anchors: Anchor[], natural: (t: number) => number, kicking: 0 | 1) {
  type State = { cost: number; feet: (0 | 1)[]; counts: number[] };
  const price = ({ contact }: Anchor, foot: 0 | 1) => {
    if (!contact) return foot === kicking ? 50 : 0;
    return foot === kicking ? 0 : contact.power > 0.3 ? 50 : 0.45;
  };
  let states: State[] = anchors.length
    ? ([0, 1] as const).map((f) => ({ cost: price(anchors[0], f), feet: [f], counts: [0] }))
    : [];
  for (let i = 1; i < anchors.length; i++) {
    const gap = anchors[i].t - anchors[i - 1].t;
    const wanted = Math.max(natural(anchors[i].t) - natural(anchors[i - 1].t), 0.5);
    states = ([0, 1] as const).map((foot) => {
      let best: State | undefined;
      for (const s of states) {
        const odd = foot !== s.feet[i - 1] ? 1 : 0;
        for (let count = 2 - odd; count < wanted + 4; count += 2) {
          const rushed = Math.max(0, QUICKEST_STEP - gap / count) * 60;
          const cost = s.cost + price(anchors[i], foot) + 1.4 * Math.abs(Math.log(count / wanted)) + rushed;
          if (!best || cost < best.cost) best = { cost, feet: [...s.feet, foot], counts: [...s.counts, count] };
        }
      }
      return best!;
    });
  }
  const best = states.sort((a, b) => a.cost - b.cost)[0];
  return { feet: best?.feet ?? [], counts: best?.counts ?? [] };
}

/** Small steps for someone who is turning or drifting on the spot. */
function shuffle(
  plan: [Step[], Step[]],
  home: (side: number, t: number) => { x: number; z: number; yaw: number },
  scale: number,
  from: number,
  to: number,
) {
  const TIME = 0.28;
  const current = (side: number, t: number) => {
    let i = plan[side].length - 1;
    while (i > 0 && plan[side][i].land > t) i--;
    return i;
  };
  for (let t = from; t < to; t += 0.04) {
    let worst: { side: 0 | 1; i: number; off: number } | undefined;
    let clear = true;
    for (const side of [0, 1] as const) {
      const i = current(side, t);
      const s = plan[side][i];
      if (t > s.lift - 0.06) clear = false;
      if (t < s.land + 0.16 || s.lift < t + TIME + 0.12) continue;
      const h = home(side, t + TIME);
      const turned = Math.abs(Math.atan2(Math.sin(h.yaw - s.yaw), Math.cos(h.yaw - s.yaw)));
      const off = Math.hypot(h.x - s.x, h.z - s.z) / (0.22 * scale) + turned / 0.7;
      if (off > 1 && off > (worst?.off ?? 0)) worst = { side, i, off };
    }
    if (!worst || !clear) continue;
    const s = plan[worst.side][worst.i];
    const next: Step = { land: t + TIME, lift: s.lift, ...home(worst.side, t + TIME + 0.08), speed: 0.5 };
    s.lift = t;
    plan[worst.side].splice(worst.i + 1, 0, next);
    t += TIME * 0.7;
  }
}

/** A smooth line through a few keys that starts and ends at rest. */
function curve(at: number[], v: number[], u: number) {
  let i = 0;
  while (i < at.length - 2 && u > at[i + 1]) i++;
  const slope = (j: number) => (j === 0 || j === at.length - 1 ? 0 : (v[j + 1] - v[j - 1]) / (at[j + 1] - at[j - 1]));
  const h = at[i + 1] - at[i];
  const w = Math.min(Math.max((u - at[i]) / h, 0), 1);
  const [w2, w3] = [w * w, w * w * w];
  return (
    v[i] * (2 * w3 - 3 * w2 + 1) + slope(i) * h * (w3 - 2 * w2 + w) + v[i + 1] * (3 * w2 - 2 * w3) + slope(i + 1) * h * (w3 - w2)
  );
}

function ease(v: number) {
  const u = Math.min(Math.max(v, 0), 1);
  return u * u * (3 - 2 * u);
}
