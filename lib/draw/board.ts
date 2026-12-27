/** What the artist can put down. Shapes differ as well as colours. */
export type Tool = "pen" | "attacker" | "defender" | "ball";
/** `points` is x, y, x, y and so on, in thousandths of the board's width. Players are a single point. */
export type Mark = { id: number; tool: Tool; points: number[] };
export const isStamp = (tool: Tool) => tool === "attacker" || tool === "defender";

/** The board shows the attacking part of the pitch, in metres. The attack goes up, as everywhere else. */
export const BOARD = { width: 68, top: -4, length: 62 };
export const BOARD_HEIGHT = Math.round((BOARD.length / BOARD.width) * 1000);
/** Longer lines are carried on as a new mark, so that each fits in one message. */
export const LONGEST = 240;
export const MOST_MARKS = 220;

const TOOLS: Tool[] = ["pen", "attacker", "defender", "ball"];

/** Anything from another player is checked before it is drawn. */
export function readMark(data: { id?: unknown; tool?: unknown; at?: unknown; points?: unknown }): { id: number; tool: Tool; at: number; points: number[] } | undefined {
  const { id, tool, at, points } = data;
  const whole = (n: unknown, most: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= most;
  if (!whole(id, 1e6) || !whole(at, LONGEST) || !TOOLS.includes(tool as Tool)) return undefined;
  if (!Array.isArray(points) || points.length % 2 || at % 2 || at + points.length > LONGEST) return undefined;
  if (!points.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2000)) return undefined;
  return { id, tool: tool as Tool, at, points: points as number[] };
}

/** Puts a piece of a mark in its place. A piece that comes before the ones it follows is left for the full copy. */
export function addPiece(marks: Mark[], piece: NonNullable<ReturnType<typeof readMark>>): Mark[] {
  const old = marks.find((m) => m.id === piece.id);
  if (!old) return piece.at || marks.length >= MOST_MARKS ? marks : [...marks, { id: piece.id, tool: piece.tool, points: piece.points }].sort((a, b) => a.id - b.id);
  if (piece.at > old.points.length) return marks;
  const points = [...old.points.slice(0, piece.at), ...piece.points, ...old.points.slice(piece.at + piece.points.length)];
  return marks.map((m) => (m === old ? { ...m, points } : m));
}

const LINES = "#f8efd8";

export function paintBoard(ctx: CanvasRenderingContext2D, w: number, h: number, marks: Mark[]) {
  const m = w / BOARD.width;
  const X = (x: number) => x * m;
  const Y = (y: number) => (y - BOARD.top) * m;
  ctx.fillStyle = "#1d7049";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1a6643";
  for (let y = 0; y < BOARD.length; y += 11) ctx.fillRect(0, Y(y), w, 5.5 * m);
  ctx.strokeStyle = `${LINES}b0`;
  ctx.lineWidth = Math.max(w / 330, 1.2);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(X(0.6), Y(BOARD.length));
  ctx.lineTo(X(0.6), Y(0));
  ctx.lineTo(X(67.4), Y(0));
  ctx.lineTo(X(67.4), Y(BOARD.length));
  ctx.rect(X(13.84), Y(0), 40.32 * m, 16.5 * m);
  ctx.rect(X(24.84), Y(0), 18.32 * m, 5.5 * m);
  ctx.moveTo(X(0), Y(52.5));
  ctx.lineTo(X(68), Y(52.5));
  ctx.stroke();
  ctx.beginPath();
  const half = Math.acos(5.5 / 9.15);
  ctx.arc(X(34), Y(11), 9.15 * m, Math.PI / 2 - half, Math.PI / 2 + half);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(34), Y(52.5), 9.15 * m, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINES;
  ctx.beginPath();
  ctx.arc(X(34), Y(11), 0.35 * m, 0, 7);
  ctx.fill();
  // The goal, with its net.
  ctx.strokeStyle = `${LINES}70`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 30.34; x <= 37.7; x += 0.92) {
    ctx.moveTo(X(x), Y(0));
    ctx.lineTo(X(x), Y(-2.4));
  }
  for (const y of [-0.8, -1.6]) {
    ctx.moveTo(X(30.34), Y(y));
    ctx.lineTo(X(37.66), Y(y));
  }
  ctx.stroke();
  ctx.strokeStyle = LINES;
  ctx.lineWidth = Math.max(w / 150, 2.5);
  ctx.strokeRect(X(30.34), Y(-2.4), 7.32 * m, 2.4 * m);

  const k = w / 1000;
  for (const { tool, points: p } of [...marks.filter((x) => !isStamp(x.tool)), ...marks.filter((x) => isStamp(x.tool))]) {
    if (p.length < 2) continue;
    const [x, y] = [p[0] * k, p[1] * k];
    if (isStamp(tool)) {
      const r = 21 * k;
      ctx.lineWidth = 5 * k;
      ctx.strokeStyle = tool === "attacker" ? LINES : "#1c1a17";
      ctx.fillStyle = tool === "attacker" ? "#22355f" : "#d23f2c";
      ctx.beginPath();
      if (tool === "attacker") ctx.arc(x, y, r, 0, 7);
      else ctx.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
      ctx.fill();
      ctx.stroke();
      continue;
    }
    ctx.lineWidth = (tool === "ball" ? 11 : 8) * k;
    ctx.strokeStyle = ctx.fillStyle = tool === "ball" ? "#8fd6ff" : LINES;
    if (p.length === 2) {
      ctx.beginPath();
      ctx.arc(x, y, ctx.lineWidth * 0.75, 0, 7);
      ctx.fill();
      continue;
    }
    ctx.setLineDash(tool === "ball" ? [26 * k, 20 * k] : []);
    ctx.beginPath();
    ctx.moveTo(x, y);
    // Through the middle of each pair of points, which rounds off a shaky finger.
    for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i] * k, p[i + 1] * k, ((p[i] + p[i + 2]) / 2) * k, ((p[i + 1] + p[i + 3]) / 2) * k);
    ctx.lineTo(p[p.length - 2] * k, p[p.length - 1] * k);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
