import type { PlayerEvent } from "../goals/schema";

/** How a player's body looks right now, on top of where they are. */
export type Motion = {
  /** 0 upright, 1 stretched out on the ground. */
  stretch: number;
  /** 0 to 1, how far a leg reaches out. */
  reach: number;
  /** Metres off the ground. */
  lift: number;
  /** Body sway in metres, away from the real position. */
  sway: number;
  /** Direction for the values above, in radians. */
  angle: number;
  sliding: boolean;
  diving: boolean;
  /** How the body lies while `stretch` is above 0. */
  ground: Ground;
  /** Seconds since that motion began. For a backflip, how far round it is, 0 to 1. */
  clock: number;
  /** How far the arms are into each gesture, 0 to 1. */
  arms: Partial<Record<Gesture, number>>;
};

export type Ground = "slide" | "fall" | "dive" | "knee-slide" | "lie-back" | "bicycle" | "backflip";
export type Gesture = "arms-wide" | "arms-up" | "fist" | "hug" | "shirt";

const GESTURES: ReadonlySet<string> = new Set<Gesture>(["arms-wide", "arms-up", "fist", "hug", "shirt"]);
export const isGesture = (type: string): type is Gesture => GESTURES.has(type);

/** Seconds from the start of a bicycle kick to the moment it meets the ball. */
export const BICYCLE_CONTACT = 0.45;

export const DEFAULT_DURATION: Record<PlayerEvent["type"], number> = {
  lunge: 0.5,
  slide: 0.9,
  fall: 1.4,
  jump: 0.55,
  turn: 0.35,
  feint: 0.36,
  dive: 1.4,
  bicycle: 2.6,
  "arms-wide": 2,
  "arms-up": 2,
  fist: 1.5,
  hug: 2.5,
  shirt: 3,
  "knee-slide": 2.5,
  "lie-back": 2.5,
  backflip: 0.9,
};

export function motionAt(events: PlayerEvent[], t: number, x: number, y: number, facing: number): Motion {
  const m: Motion = { stretch: 0, reach: 0, lift: 0, sway: 0, angle: facing, sliding: false, diving: false, ground: "fall", clock: 0, arms: {} };
  for (const e of events) {
    const d = e.duration ?? DEFAULT_DURATION[e.type];
    const u = (t - e.t) / d;
    if (u < 0 || u > 1 || e.type === "turn") continue;
    if (isGesture(e.type)) {
      m.arms[e.type] = Math.max(m.arms[e.type] ?? 0, ramp(t - e.t, 0.3) * ramp(e.t + d - t, 0.35));
      continue;
    }
    m.angle = e.towards ? Math.atan2(e.towards[1] - y, e.towards[0] - x) : facing;
    const swing = Math.sin(Math.PI * Math.min(u * 1.15, 1));
    switch (e.type) {
      case "lunge":
        m.reach = swing;
        m.sway = 0.3 * swing;
        break;
      case "feint":
        m.sway = 0.45 * swing;
        break;
      case "jump":
        m.lift = 0.6 * swing;
        break;
      case "slide":
        m.stretch = ramp(u, 0.14) * ramp(1 - u, 0.22);
        m.reach = m.stretch;
        m.sliding = true;
        m.ground = "slide";
        break;
      case "fall":
        m.stretch = ramp(u, 0.2) * ramp(1 - u, 0.15);
        m.ground = "fall";
        break;
      case "knee-slide":
      case "lie-back":
        m.stretch = ramp(t - e.t, 0.4) * ramp(e.t + d - t, 0.5);
        m.ground = e.type;
        break;
      case "bicycle":
        m.stretch = ramp(t - e.t, 0.28) * ramp(e.t + d - t, 0.6);
        m.ground = e.type;
        m.clock = t - e.t;
        break;
      case "backflip":
        m.stretch = ramp(t - e.t, 0.12) * ramp(e.t + d - t, 0.12);
        m.ground = e.type;
        m.clock = u;
        break;
      case "dive":
        m.stretch = ramp(u, 0.14) * ramp(1 - u, 0.1);
        m.lift = 0.5 * Math.sin(Math.PI * Math.min(u / 0.35, 1));
        m.diving = true;
        m.ground = "dive";
        break;
    }
  }
  return m;
}

function ramp(u: number, over: number) {
  const k = Math.min(Math.max(u / over, 0), 1);
  return k * k * (3 - 2 * k);
}
