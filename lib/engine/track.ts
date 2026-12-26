import type { PathPoint } from "../goals/schema";

type Vec = { x: number; y: number };

/**
 * Smooth movement through timed points. Speed carries through ordinary points.
 * At a `sharp` point the runner brakes, then leaves in the new direction, so a
 * cut stays a corner instead of turning into a curve.
 */
export function buildPath(points: PathPoint[]): (t: number) => Vec {
  if (points.length === 1) return () => ({ x: points[0].x, y: points[0].y });

  const slope = points.slice(1).map((p, i) => {
    const dt = Math.max(p.t - points[i].t, 1e-6);
    return { x: (p.x - points[i].x) / dt, y: (p.y - points[i].y) / dt };
  });
  const last = points.length - 1;
  const arrive: Vec[] = [];
  const leave: Vec[] = [];

  points.forEach((p, i) => {
    const before = slope[i - 1] ?? slope[i];
    const after = slope[i] ?? slope[i - 1];
    if (p.sharp && i > 0 && i < last) {
      arrive.push(scale(before, 0.55));
      leave.push(scale(after, 0.6));
      return;
    }
    let v = before;
    if (i > 0 && i < last) {
      const a = points[i].t - points[i - 1].t;
      const b = points[i + 1].t - points[i].t;
      v = { x: (before.x * b + after.x * a) / (a + b), y: (before.y * b + after.y * a) / (a + b) };
      const cap = 1.4 * Math.min(len(before), len(after));
      if (len(v) > cap) v = scale(v, cap / (len(v) || 1));
    }
    arrive.push(v);
    leave.push(v);
  });

  return (t) => {
    if (t <= points[0].t) return { x: points[0].x, y: points[0].y };
    if (t >= points[last].t) return { x: points[last].x, y: points[last].y };
    let i = 0;
    while (t > points[i + 1].t) i++;
    const h = points[i + 1].t - points[i].t;
    const u = (t - points[i].t) / h;
    return {
      x: hermite(points[i].x, leave[i].x * h, points[i + 1].x, arrive[i + 1].x * h, u),
      y: hermite(points[i].y, leave[i].y * h, points[i + 1].y, arrive[i + 1].y * h, u),
    };
  };
}

/** One value over time that never overshoots its keyframes. Used for the camera. */
export function buildValue(keys: { t: number; v: number }[]): (t: number) => number {
  const last = keys.length - 1;
  const d = keys.slice(1).map((k, i) => (k.v - keys[i].v) / Math.max(k.t - keys[i].t, 1e-6));
  const m = keys.map((_, i) => {
    if (i === 0 || i === last) return 0;
    if (d[i - 1] * d[i] <= 0) return 0;
    return (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (t) => {
    if (t <= keys[0].t) return keys[0].v;
    if (t >= keys[last].t) return keys[last].v;
    let i = 0;
    while (t > keys[i + 1].t) i++;
    const h = keys[i + 1].t - keys[i].t;
    return hermite(keys[i].v, m[i] * h, keys[i + 1].v, m[i + 1] * h, (t - keys[i].t) / h);
  };
}

function hermite(p0: number, m0: number, p1: number, m1: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * m1;
}

const len = (v: Vec) => Math.hypot(v.x, v.y);
const scale = (v: Vec, k: number) => ({ x: v.x * k, y: v.y * k });
