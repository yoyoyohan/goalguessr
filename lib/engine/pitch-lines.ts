import { PITCH } from "./pitch";

export type Pt = [number, number];

/** Repeatable randomness, so the sketch looks the same every time. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A hand-drawn version of a line: low, slow wobble, in metres. */
function wobble(points: Pt[], seed: number, size = 0.13): Pt[] {
  const r = seeded(seed);
  const [a, b, c, d] = [r() * 6, r() * 6, 0.25 + r() * 0.15, 0.55 + r() * 0.2];
  let travelled = 0;
  return points.map(([x, y], i) => {
    if (i) travelled += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    return [
      x + size * (Math.sin(travelled * c + a) + 0.4 * Math.sin(travelled * d + b)),
      y + size * (Math.cos(travelled * c + b) + 0.4 * Math.cos(travelled * d + a)),
    ];
  });
}

function line(x1: number, y1: number, x2: number, y2: number): Pt[] {
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  return Array.from({ length: n + 1 }, (_, i) => [x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]);
}

function arc(x: number, y: number, r: number, from: number, to: number): Pt[] {
  return Array.from({ length: 49 }, (_, i) => {
    const a = from + ((to - from) * i) / 48;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

/** Every pitch marking as hand-drawn strokes, in metres. */
export function pitchStrokes(): Pt[][][] {
  const { width: w, length: l, centreX: c, boxWidth, boxDepth, sixWidth, sixDepth, spot, circle } = PITCH;
  const dip = Math.asin((boxDepth - spot) / circle);
  const shapes: Pt[][] = [
    line(0, 0, w, 0),
    line(0, l, w, l),
    line(0, 0, 0, l),
    line(w, 0, w, l),
    line(0, l / 2, w, l / 2),
    arc(c, l / 2, circle, 0, Math.PI * 2),
  ];
  for (const flip of [false, true]) {
    const y = (v: number) => (flip ? l - v : v);
    const s = flip ? -1 : 1;
    for (const [bw, bd] of [[boxWidth, boxDepth], [sixWidth, sixDepth]]) {
      shapes.push(line(c - bw / 2, y(0), c - bw / 2, y(bd)), line(c - bw / 2, y(bd), c + bw / 2, y(bd)), line(c + bw / 2, y(bd), c + bw / 2, y(0)));
    }
    shapes.push(arc(c, y(spot), circle, s * dip, s * (Math.PI - dip)));
    shapes.push(arc(c, y(spot), 0.16, 0, Math.PI * 2));
  }
  shapes.push(arc(c, l / 2, 0.16, 0, Math.PI * 2));
  // Two passes of the pen that do not quite agree.
  return [shapes.map((p, i) => wobble(p, 11 + i * 7)), shapes.map((p, i) => wobble(p, 503 + i * 13, 0.09))];
}
