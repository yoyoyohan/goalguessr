import type { BallSegment, Goal } from "../goals/schema";
import { segmentStart } from "./ball";
import { compileGoal, type CompiledPlayer } from "./compile";
import { PITCH } from "./pitch";

export const LIMITS = {
  playerSpeed: 10,
  teleportSpeed: 14,
  ballSpeed: 40,
  dribbleDistance: 3.5,
  touchDistance: 1.3,
  strikeDistance: 1,
  receiveDistance: 1.5,
  overlapDistance: 0.5,
  overlapTime: 0.3,
  ballJump: 0.3,
} as const;

export type Problem = { goal: string; t: number; player: string; rule: string; message: string };

const STEP = 1 / 60;

export function checkGoal(goal: Goal): Problem[] {
  const problems: Problem[] = [];
  const add = (t: number, player: string, rule: string, message: string) =>
    problems.push({ goal: goal.id, t: Math.round(t * 100) / 100, player, rule, message });

  checkStructure(goal, add);
  // Without sensible times and ids the movement cannot be measured.
  if (problems.length) return problems;

  const c = compileGoal(goal);
  const byId = new Map(c.players.map((p) => [p.data.id, p]));

  for (const p of c.players) checkSpeed(p, goal, add);
  checkBallSpeed(c, add);
  checkOverlaps(c.players, goal, add);

  goal.ball.forEach((s, i) => {
    if (i > 0) {
      const a = c.ball(s.from - 1e-4);
      const [x, y] = s.type === "dribble" && s.touches[0].t > s.from ? [a.x, a.y] : segmentStart(s);
      const gap = Math.hypot(x - a.x, y - a.y);
      if (gap > LIMITS.ballJump) add(s.from, "ball", "ball-jump", `The ball jumps ${gap.toFixed(1)} m between two parts of the move`);
    }
    if (s.type === "dribble") {
      checkDribble(s, byId.get(s.player)!, c, add);
      return;
    }
    if (s.type === "loose") return;

    const hitterId = s.player ?? carrierBefore(goal.ball, i);
    const hitter = hitterId ? byId.get(hitterId) : undefined;
    if (!hitter) add(s.from, "unknown", "strike-distance", `No player is set for this ${s.type}. Add "player"`);
    else {
      const d = distance(hitter, s.from, s.path[0]);
      if (d > LIMITS.strikeDistance)
        add(s.from, hitter.data.id, "strike-distance", `The ${s.type} starts ${d.toFixed(1)} m from the player who hits it (limit ${LIMITS.strikeDistance} m)`);
    }
    if (s.type === "shot") return;
    const receiverId = s.receiver ?? carrierAfter(goal.ball, i);
    const receiver = receiverId ? byId.get(receiverId) : undefined;
    if (!receiver) add(s.to, "unknown", "receive-distance", `No player receives this ${s.type}. Add "receiver"`);
    else {
      const d = distance(receiver, s.to, s.path[s.path.length - 1]);
      if (d > LIMITS.receiveDistance)
        add(s.to, receiver.data.id, "receive-distance", `The ${s.type} arrives ${d.toFixed(1)} m from the player who receives it (limit ${LIMITS.receiveDistance} m)`);
    }
  });

  const end = c.ball(c.goalTime);
  const lastHitter = goal.ball[goal.ball.length - 1].player ?? carrierBefore(goal.ball, goal.ball.length - 1) ?? "ball";
  if (Math.abs(end.y) > 0.3) add(c.goalTime, lastHitter, "goal", `The ball ends ${Math.abs(end.y).toFixed(1)} m from the goal line`);
  if (end.x < PITCH.leftPost || end.x > PITCH.rightPost)
    add(c.goalTime, lastHitter, "goal", `The ball crosses at x = ${end.x.toFixed(2)}, outside the posts (${PITCH.leftPost} to ${PITCH.rightPost})`);
  if (end.z > PITCH.barHeight) add(c.goalTime, lastHitter, "goal", `The ball crosses ${end.z.toFixed(2)} m high, over the bar (${PITCH.barHeight} m)`);

  return problems.sort((a, b) => a.t - b.t);
}

type Add = (t: number, player: string, rule: string, message: string) => void;

function checkStructure(goal: Goal, add: Add) {
  const ids = new Set<string>();
  for (const p of goal.players) {
    if (ids.has(p.id)) add(0, p.id, "structure", "Two players have this id");
    ids.add(p.id);
    p.path.forEach((pt, i) => {
      if (i > 0 && pt.t <= p.path[i - 1].t) add(pt.t, p.id, "structure", "Path times must go up");
    });
  }
  goal.ball.forEach((s, i) => {
    const named = [s.player, s.type === "dribble" ? undefined : s.receiver];
    for (const id of named) if (id && !ids.has(id)) add(s.from, id, "structure", "The ball uses a player who is not in this goal");
    if (s.to <= s.from) add(s.from, "ball", "structure", "A ball segment must end after it starts");
    if (i > 0 && Math.abs(s.from - goal.ball[i - 1].to) > 0.02) add(s.from, "ball", "structure", "Ball segments must follow each other with no gap");
    if (s.track) {
      const times = s.track.map((p) => p[0]);
      if (times.some((t, n) => n > 0 && t <= times[n - 1])) add(s.from, "ball", "structure", "Track times must go up");
      if (Math.abs(times[0] - s.from) > 0.02 || Math.abs(times[times.length - 1] - s.to) > 0.02)
        add(s.from, "ball", "structure", "A ball track must start and end with its segment");
    }
    if (s.type === "dribble")
      s.touches.forEach((k, n) => {
        if (k.t < s.from || k.t > s.to || (n > 0 && k.t <= s.touches[n - 1].t)) add(k.t, s.player, "structure", "Touch times must go up and stay inside the dribble");
      });
  });
  const last = goal.ball[goal.ball.length - 1];
  if (last.type !== "shot") add(last.from, "ball", "structure", "The last ball segment must be a shot");
  if (Math.abs(last.from - goal.strikeTime) > 0.02) add(goal.strikeTime, "ball", "structure", `strikeTime does not match the shot, which starts at ${last.from}`);
  if (goal.duration < last.to + 0.5) add(last.to, "ball", "structure", "Leave at least 0.5 s after the ball goes in");
}

function checkSpeed(p: CompiledPlayer, goal: Goal, add: Add) {
  let worst = 0;
  let worstT = 0;
  const flush = () => {
    if (worst > LIMITS.teleportSpeed) add(worstT, p.data.id, "teleport", `Jumps between points at ${worst.toFixed(1)} m/s`);
    else if (worst > LIMITS.playerSpeed) add(worstT, p.data.id, "player-speed", `Runs at ${worst.toFixed(1)} m/s (limit ${LIMITS.playerSpeed} m/s)`);
    worst = 0;
  };
  for (let t = 0; t < goal.duration; t += STEP) {
    const a = p.position(t);
    const b = p.position(t + STEP);
    const v = Math.hypot(b.x - a.x, b.y - a.y) / STEP;
    if (v > LIMITS.playerSpeed) {
      if (v > worst) [worst, worstT] = [v, t];
    } else flush();
  }
  flush();
}

function checkBallSpeed(c: ReturnType<typeof compileGoal>, add: Add) {
  let worst = 0;
  let worstT = 0;
  const flush = () => {
    if (worst > LIMITS.ballSpeed) add(worstT, "ball", "ball-speed", `The ball moves at ${worst.toFixed(1)} m/s (limit ${LIMITS.ballSpeed} m/s)`);
    worst = 0;
  };
  for (let t = 0; t + STEP <= c.goalTime; t += STEP) {
    const a = c.ball(t);
    const b = c.ball(t + STEP);
    // Jumps between segments have their own rule.
    const v = a.segment === b.segment ? Math.hypot(b.x - a.x, b.y - a.y) / STEP : 0;
    if (v > LIMITS.ballSpeed) {
      if (v > worst) [worst, worstT] = [v, t];
    } else flush();
  }
  flush();
}

function checkDribble(s: Extract<BallSegment, { type: "dribble" }>, p: CompiledPlayer, c: ReturnType<typeof compileGoal>, add: Add) {
  let worst = 0;
  let worstT = 0;
  for (let t = s.from; t <= s.to; t += STEP) {
    const b = c.ball(t);
    const d = distance(p, t, [b.x, b.y]);
    if (d > worst) [worst, worstT] = [d, t];
  }
  if (worst > LIMITS.dribbleDistance) add(worstT, p.data.id, "dribble-distance", `The ball gets ${worst.toFixed(1)} m away while dribbling (limit ${LIMITS.dribbleDistance} m)`);
  for (const k of s.touches) {
    const d = distance(p, k.t, [k.x, k.y]);
    if (d > LIMITS.touchDistance) add(k.t, p.data.id, "touch-distance", `Touches the ball from ${d.toFixed(1)} m away (limit ${LIMITS.touchDistance} m)`);
  }
}

function checkOverlaps(players: CompiledPlayer[], goal: Goal, add: Add) {
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++) {
      const [a, b] = [players[i], players[j]];
      let since = -1;
      for (let t = 0; t <= goal.duration + STEP; t += STEP) {
        const p = a.position(t);
        const q = b.position(t);
        const close = t <= goal.duration && Math.hypot(p.x - q.x, p.y - q.y) < LIMITS.overlapDistance;
        if (close && since < 0) since = t;
        if (!close && since >= 0) {
          const tackle = [a, b].some((x) => x.data.events?.some((e) => e.tackle && e.t < t + 0.3 && e.t > since - 0.6));
          if (t - since > LIMITS.overlapTime && !tackle)
            add(since, `${a.data.id} and ${b.data.id}`, "overlap", `Share the same spot for ${(t - since).toFixed(1)} s. Move one, or mark a tackle`);
          since = -1;
        }
      }
    }
}

function distance(p: CompiledPlayer, t: number, [x, y]: [number, number]) {
  const q = p.position(t);
  return Math.hypot(q.x - x, q.y - y);
}

function carrierBefore(ball: BallSegment[], i: number): string | undefined {
  const s = ball[i - 1];
  if (!s) return undefined;
  return s.type === "dribble" ? s.player : s.receiver;
}

function carrierAfter(ball: BallSegment[], i: number): string | undefined {
  return ball[i + 1]?.player;
}
