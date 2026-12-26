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
};

export const DEFAULT_DURATION: Record<PlayerEvent["type"], number> = {
  lunge: 0.5,
  slide: 0.9,
  fall: 1.4,
  jump: 0.55,
  turn: 0.35,
  feint: 0.36,
  dive: 1.4,
};

export function motionAt(events: PlayerEvent[], t: number, x: number, y: number, facing: number): Motion {
  const m: Motion = { stretch: 0, reach: 0, lift: 0, sway: 0, angle: facing, sliding: false, diving: false };
  for (const e of events) {
    const d = e.duration ?? DEFAULT_DURATION[e.type];
    const u = (t - e.t) / d;
    if (u < 0 || u > 1 || e.type === "turn") continue;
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
        break;
      case "fall":
        m.stretch = ramp(u, 0.2) * ramp(1 - u, 0.15);
        break;
      case "dive":
        m.stretch = ramp(u, 0.14) * ramp(1 - u, 0.1);
        m.lift = 0.5 * Math.sin(Math.PI * Math.min(u / 0.35, 1));
        m.diving = true;
        break;
    }
  }
  return m;
}

function ramp(u: number, over: number) {
  const k = Math.min(Math.max(u / over, 0), 1);
  return k * k * (3 - 2 * k);
}
