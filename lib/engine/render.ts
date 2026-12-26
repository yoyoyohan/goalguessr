import { RATE, type CompiledGoal, type PlayerFrame } from "./compile";
import { PITCH } from "./pitch";

export const INK = {
  paper: "#f7f1df",
  grid: "#cfdcdf",
  pencil: "#6d6a63",
  attack: "#1d2230",
  defend: "#cf2e2e",
  ball: "#1f5fd6",
} as const;

export type DrawOptions = { names?: boolean; reducedMotion?: boolean };
type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

/** Repeatable randomness, so the sketch looks the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A hand-drawn version of a line: low, slow wobble, in metres. */
function wobble(points: Pt[], seed: number, size = 0.13): Path2D {
  const r = seeded(seed);
  const [a, b, c, d] = [r() * 6, r() * 6, 0.25 + r() * 0.15, 0.55 + r() * 0.2];
  const path = new Path2D();
  let travelled = 0;
  points.forEach(([x, y], i) => {
    if (i) travelled += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    const dx = size * (Math.sin(travelled * c + a) + 0.4 * Math.sin(travelled * d + b));
    const dy = size * (Math.cos(travelled * c + b) + 0.4 * Math.cos(travelled * d + a));
    if (i) path.lineTo(x + dx, y + dy);
    else path.moveTo(x + dx, y + dy);
  });
  return path;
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

function pitchLines(): Path2D[] {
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
  const passes = [new Path2D(), new Path2D()];
  shapes.forEach((p, i) => {
    passes[0].addPath(wobble(p, 11 + i * 7));
    passes[1].addPath(wobble(p, 503 + i * 13, 0.09));
  });
  return passes;
}

/** Body outlines, three of each, swapped a few times a second like a flip-book. */
function outlines(corners: number, seed: number): Pt[][] {
  return [0, 1, 2].map((n) => {
    const r = seeded(seed + n * 97);
    return Array.from({ length: corners }, (_, i) => {
      const a = (i / corners) * Math.PI * 2 + (corners === 4 ? Math.PI / 4 : 0);
      const size = (corners === 4 ? 1.22 : 1) * (0.95 + r() * 0.1);
      return [Math.cos(a) * size, Math.sin(a) * size];
    });
  });
}

const DISC = outlines(14, 5);
const SQUARE = outlines(4, 71);

export function createRenderer(goal: CompiledGoal) {
  // Made on the first draw, because the server has no Path2D.
  let lines: Path2D[] | undefined;
  const trail = buildTrail(goal);

  return function draw(ctx: Ctx, width: number, height: number, t: number, options: DrawOptions = {}) {
    const cam = goal.camera(t);
    const scale = (width / PITCH.width) * cam.zoom;
    const halfW = width / scale / 2;
    const halfH = height / scale / 2;
    const cx = halfW * 2 >= PITCH.width ? 34 : clamp(cam.x, halfW - 3, PITCH.width + 3 - halfW);
    const cy = clamp(cam.y, halfH - 4.5, PITCH.length + 3 - halfH);
    const X = (x: number) => (x - cx) * scale + width / 2;
    const Y = (y: number) => (y - cy) * scale + height / 2;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    drawPaper(ctx, width, height, scale, cx, cy);

    ctx.save();
    ctx.translate(width / 2 - cx * scale, height / 2 - cy * scale);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK.pencil;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.25 / scale;
    lines ??= pitchLines();
    for (const p of lines) ctx.stroke(p);
    ctx.restore();

    drawNet(ctx, X, Y, scale, goal, t, options.reducedMotion);
    drawTrail(ctx, X, Y, scale, trail, t);

    const boil = options.reducedMotion ? 0 : Math.floor(t * 7) % 3;
    const frames = goal.players.map((p) => ({ p, f: p.frame(t) }));
    // Uninvolved players first, key players on top.
    frames.sort((a, b) => Number(a.p.data.key) - Number(b.p.data.key));
    for (const { p, f } of frames) drawSmear(ctx, X, Y, scale, p.frame, f, t, p.data.side);
    for (const { p, f } of frames) drawPlayer(ctx, X(f.x), Y(f.y), scale, f, p.data.side, p.data.role === "keeper", p.data.key, boil);

    drawBall(ctx, X, Y, scale, goal, t);

    if (options.names) {
      // The player nearest the ball is named first. A name that would cover another is left out.
      const b = goal.ball(t);
      const taken: Box[] = [];
      const near = (f: PlayerFrame) => Math.hypot(f.x - b.x, f.y - b.y);
      for (const { p, f } of [...frames].sort((a, c) => near(a.f) - near(c.f)))
        if (p.data.key && p.data.label) drawName(ctx, p.data.label, X(f.x), Y(f.y), scale, p.data.side, width, taken);
    }
  };
}

function drawPaper(ctx: Ctx, w: number, h: number, scale: number, cx: number, cy: number) {
  ctx.fillStyle = INK.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = INK.grid;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.55;
  // Squared notebook paper. The squares move with the drawing.
  const gap = 2.5;
  ctx.beginPath();
  for (let x = Math.ceil((cx - w / scale / 2) / gap) * gap; (x - cx) * scale < w / 2; x += gap) {
    const px = (x - cx) * scale + w / 2;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
  }
  for (let y = Math.ceil((cy - h / scale / 2) / gap) * gap; (y - cy) * scale < h / 2; y += gap) {
    const py = (y - cy) * scale + h / 2;
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

type Map1 = (v: number) => number;

function drawNet(ctx: Ctx, X: Map1, Y: Map1, scale: number, goal: CompiledGoal, t: number, still?: boolean) {
  const { leftPost: l, rightPost: r, netDepth: d } = PITCH;
  const since = t - goal.goalTime;
  const hit = goal.ball(goal.goalTime + 0.12);
  const push = since > 0 ? (still ? 0.3 : Math.exp(-since * 2.6) * Math.cos(since * 17) * 0.75 + 0.18) * Math.min(since / 0.08, 1) : 0;
  const node = (x: number, y: number): Pt => {
    const near = Math.exp(-((x - hit.x) ** 2) / 1.6 - ((y - hit.y) ** 2) / 2.5);
    return [X(x + (x - hit.x) * near * push * 0.35), Y(y - near * push * 1.1 * Math.min(1, -y))];
  };
  ctx.strokeStyle = INK.pencil;
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  const cols = 14;
  const rows = 5;
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const p = node(l + ((r - l) * i) / cols, (-d * j) / rows);
      ctx[j ? "lineTo" : "moveTo"](p[0], p[1]);
    }
  for (let j = 1; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const p = node(l + ((r - l) * i) / cols, (-d * j) / rows);
      ctx[i ? "lineTo" : "moveTo"](p[0], p[1]);
    }
  ctx.stroke();
  ctx.globalAlpha = 1;
  const last = goal.goal.ball[goal.goal.ball.length - 1];
  const hits = last.type === "shot" ? last.hits : undefined;
  const ring = since > 0 && !still ? Math.sin(since * 70) * Math.exp(-since * 7) * 2.2 : 0;
  ctx.strokeStyle = INK.attack;
  ctx.lineWidth = Math.max(2.4, 0.16 * scale);
  ctx.beginPath();
  ctx.moveTo(X(l), Y(0));
  ctx.lineTo(X(r), Y(0) + (hits === "bar" ? ring : 0));
  ctx.stroke();
  ctx.fillStyle = INK.attack;
  for (const [x, shake] of [[l, hits === "left-post"], [r, hits === "right-post"]] as const) {
    ctx.beginPath();
    ctx.arc(X(x) + (shake ? ring : 0), Y(0), Math.max(3, 0.2 * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  if (hits && hits !== "bar" && since > 0 && since < 0.35) burst(ctx, X(hits === "left-post" ? l : r), Y(0), 0.8 * scale, since / 0.35, INK.ball);
}

type Trail = { t: number; x: number; y: number; kind: "shot" | "pass" | "dot" | "touch" }[][];

function buildTrail(goal: CompiledGoal): Trail {
  return goal.goal.ball.map((s) => {
    const kind = s.type === "shot" ? "shot" : s.type === "dribble" ? "dot" : "pass";
    const out: Trail[number] = [];
    let last: { x: number; y: number } | undefined;
    for (let t = s.from; t <= s.to; t += 1 / RATE) {
      const b = goal.ball(t);
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= (kind === "dot" ? 0.62 : 0.3)) {
        out.push({ t, x: b.x, y: b.y, kind });
        last = b;
      }
    }
    if (s.type === "dribble") for (const k of s.touches) out.push({ ...k, kind: "touch" });
    else {
      const [x, y] = s.path[s.path.length - 1];
      out.push({ t: s.to, x, y, kind });
    }
    return out;
  });
}

function drawTrail(ctx: Ctx, X: Map1, Y: Map1, scale: number, trail: Trail, t: number) {
  ctx.strokeStyle = INK.ball;
  ctx.fillStyle = INK.ball;
  for (const part of trail) {
    if (part[0].kind === "dot") {
      for (const p of part) {
        if (p.t > t) continue;
        ctx.beginPath();
        if (p.kind === "touch") {
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 1.5;
          ctx.arc(X(p.x), Y(p.y), Math.max(3, 0.3 * scale), 0, Math.PI * 2);
          ctx.stroke();
          if (t - p.t < 0.28) burst(ctx, X(p.x), Y(p.y), Math.max(8, 0.85 * scale), (t - p.t) / 0.28, INK.ball);
        } else {
          ctx.globalAlpha = 0.6;
          ctx.arc(X(p.x), Y(p.y), 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }
    if (part[0].t > t) continue;
    const shot = part[0].kind === "shot";
    ctx.globalAlpha = shot ? 0.95 : 0.6;
    ctx.lineWidth = shot ? 3.6 : 1.7;
    ctx.beginPath();
    let end = part[0];
    for (const p of part) {
      if (p.t > t) {
        // Carry the line right up to the ball between two stored points.
        const f = (t - end.t) / (p.t - end.t || 1);
        ctx.lineTo(X(end.x + (p.x - end.x) * f), Y(end.y + (p.y - end.y) * f));
        break;
      }
      ctx.lineTo(X(p.x), Y(p.y));
      end = p;
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function burst(ctx: Ctx, x: number, y: number, size: number, u: number, colour: string) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 1 - u;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const [from, to] = [size * (0.6 + u * 0.5), size * (0.85 + u * 0.9)];
    ctx.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
    ctx.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to);
  }
  ctx.stroke();
  ctx.restore();
}

/** Ink dragged behind a sprinter. */
function drawSmear(ctx: Ctx, X: Map1, Y: Map1, scale: number, frame: (t: number) => PlayerFrame, now: PlayerFrame, t: number, side: string) {
  const strength = clamp((now.speed - 4) / 4, 0, 1);
  if (strength === 0) return;
  ctx.strokeStyle = side === "attack" ? INK.attack : INK.defend;
  ctx.lineWidth = bodySize(scale) * 0.9;
  ctx.globalAlpha = 0.1 * strength;
  for (const back of [0.1, 0.2]) {
    const p = frame(Math.max(0, t - back));
    ctx.beginPath();
    ctx.moveTo(X(now.x), Y(now.y));
    ctx.lineTo(X(p.x), Y(p.y));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const bodySize = (scale: number) => Math.max(0.56 * scale, 5.6);

function drawPlayer(ctx: Ctx, px: number, py: number, scale: number, f: PlayerFrame, side: "attack" | "defend", keeper: boolean, key: boolean, boil: number) {
  const m = f.motion;
  const size = bodySize(scale) * (1 + m.lift * 0.28);
  const colour = side === "attack" ? INK.attack : INK.defend;
  ctx.save();
  ctx.translate(px, py);

  if (m.lift > 0.02) {
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = INK.attack;
    ctx.beginPath();
    ctx.ellipse(m.lift * scale * 0.7, m.lift * scale * 0.9, size, size * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = key ? 1 : 0.62;
  ctx.strokeStyle = colour;

  if (m.sliding && m.stretch > 0.05) {
    // Scuffed turf behind the slide.
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const o of [-0.5, 0, 0.5]) {
      const [c, s] = [Math.cos(m.angle), Math.sin(m.angle)];
      const [a, b] = [-size * 1.5, -size * (2.1 + 1.6 * m.stretch - Math.abs(o))];
      ctx.moveTo(c * a - s * o * size, s * a + c * o * size);
      ctx.lineTo(c * b - s * o * size, s * b + c * o * size);
    }
    ctx.stroke();
  }

  if (m.stretch > 0.05) {
    // On the ground or at full stretch: a long body instead of a dot.
    ctx.rotate(m.angle);
    const long = size * (1 + 1.25 * m.stretch);
    const thin = size * (1 - 0.25 * m.stretch);
    ctx.lineWidth = Math.max(2, size * 0.3);
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(long * 0.5, s * thin * 0.5);
      ctx.lineTo(long + size * (m.diving ? 0.95 : 0.7) * m.stretch, s * thin * (m.diving ? 0.35 : 0.75));
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, long, thin, 0, 0, Math.PI * 2);
    paint(ctx, side, colour, size);
    ctx.restore();
    return;
  }

  ctx.rotate(f.facing);
  // Two feet that stride as the player covers ground.
  const swing = Math.sin(f.stride * 2.3) * clamp(f.speed / 5, 0, 1) * 0.75;
  ctx.lineWidth = Math.max(2, size * 0.36);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(0, s * size * 0.45);
    ctx.lineTo(size * (0.35 + s * swing * 1.25), s * size * 0.5);
  }
  if (m.reach > 0.05) {
    const a = m.angle - f.facing;
    const reach = size + scale * 0.75 * m.reach;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
  }
  if (keeper) {
    ctx.moveTo(size * 0.3, -size * 1.75);
    ctx.lineTo(0, 0);
    ctx.lineTo(size * 0.3, size * 1.75);
  }
  ctx.stroke();

  const outline = (side === "attack" ? DISC : SQUARE)[boil];
  ctx.beginPath();
  if (side === "attack") {
    smoothClosed(ctx, outline, size);
  } else {
    outline.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x * size, y * size));
    ctx.closePath();
  }
  paint(ctx, side, colour, size);

  // Facing mark.
  ctx.lineWidth = Math.max(2, size * 0.3);
  ctx.strokeStyle = side === "attack" ? INK.paper : colour;
  ctx.beginPath();
  ctx.moveTo(size * 0.05, 0);
  ctx.lineTo(size * 0.72, 0);
  ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, size * 0.34);
  ctx.beginPath();
  ctx.moveTo(size * 1.0, -size * 0.28);
  ctx.lineTo(size * 1.42, 0);
  ctx.lineTo(size * 1.0, size * 0.28);
  ctx.stroke();
  ctx.restore();
}

function paint(ctx: Ctx, side: "attack" | "defend", colour: string, size: number) {
  ctx.fillStyle = side === "attack" ? colour : INK.paper;
  ctx.fill();
  ctx.lineWidth = side === "attack" ? 1.2 : Math.max(2, size * 0.28);
  ctx.strokeStyle = colour;
  ctx.stroke();
}

function smoothClosed(ctx: Ctx, pts: Pt[], size: number) {
  const n = pts.length;
  const mid = (i: number): Pt => [((pts[i % n][0] + pts[(i + 1) % n][0]) / 2) * size, ((pts[i % n][1] + pts[(i + 1) % n][1]) / 2) * size];
  ctx.moveTo(...mid(0));
  for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(pts[i % n][0] * size, pts[i % n][1] * size, ...mid(i));
  ctx.closePath();
}

function drawBall(ctx: Ctx, X: Map1, Y: Map1, scale: number, goal: CompiledGoal, t: number) {
  const b = goal.ball(t);
  const base = Math.max(0.27 * scale, 3.4);
  const size = base * (1 + Math.min(b.z, 12) * 0.085);
  const [x, y] = [X(b.x), Y(b.y)];
  ctx.fillStyle = INK.attack;
  ctx.globalAlpha = b.z > 0.1 ? 0.26 : 0.16;
  ctx.beginPath();
  const gap = Math.max(b.z * 0.32 * scale, 0);
  ctx.ellipse(x + 1 + gap * 0.75, y + 1.5 + gap, base * 1.05, base * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK.paper;
  ctx.beginPath();
  ctx.arc(x, y, size + 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK.ball;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK.paper;
  ctx.beginPath();
  ctx.arc(x - size * 0.3, y - size * 0.32, size * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

type Box = { x: number; y: number; w: number };

function drawName(ctx: Ctx, name: string, x: number, y: number, scale: number, side: string, width: number, taken: Box[]) {
  ctx.font = `18px "Gochi Hand", cursive`;
  ctx.textAlign = "center";
  const half = ctx.measureText(name).width / 2 + 4;
  const px = clamp(x, half, width - half);
  const offset = bodySize(scale) * 1.6;
  const py = [y + offset + 14, y - offset - 4].find((v) => taken.every((b) => Math.abs(b.y - v) > 17 || Math.abs(b.x - px) > b.w + half));
  if (py === undefined) return;
  taken.push({ x: px, y: py, w: half });
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK.paper;
  ctx.strokeText(name, px, py);
  ctx.fillStyle = side === "attack" ? INK.attack : INK.defend;
  ctx.fillText(name, px, py);
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(Math.max(v, lo), hi);
}
