import type { Goal } from "../goals/schema";

/** One piece of music. `dropBeat` is where it kicks in, counted in beats from the start. */
export type Track = { id: string; bpm: number; dropBeat: number };
export type Camera = "run" | "low" | "tight" | "flight" | "net" | "party";
/** Between `at` and `end` seconds of the replay, show the goal from `from` to `to` through one camera. */
export type Cut = { at: number; end: number; from: number; to: number; camera: Camera };
/** `drop` is the strike and `land` is the ball going in. Both sit exactly on a beat. */
export type Edit = { beat: number; skip: number; length: number; drop: number; land: number; name: number; year: number; points: number; cuts: Cut[] };

type Moments = { strikeTime: number; goalTime: number; duration: number };

/**
 * Cuts the highlight replay from the goal's own times and the track's beat, so nobody has to edit one by hand.
 * A first try gets the longer build-up and a longer party.
 */
export function buildEdit({ strikeTime, goalTime, duration }: Moments, track: Track, big: boolean): Edit {
  const beat = 60 / track.bpm;
  const lead = big ? track.dropBeat : Math.min(4, track.dropBeat);
  const drop = lead * beat;

  // Work back from the strike: normal speed, then half, then nearly stopped.
  const plan: { beats: number; speed: number; camera: Camera }[] = big
    ? [{ beats: lead - 4, speed: 1, camera: "run" }, { beats: 2, speed: 0.5, camera: "low" }, { beats: 2, speed: 0.2, camera: "tight" }]
    : [{ beats: lead - 2, speed: 0.7, camera: "run" }, { beats: 2, speed: 0.25, camera: "tight" }];
  const wanted = plan.reduce((sum, p) => sum + p.beats * beat * p.speed, 0);
  const squeeze = Math.min(1, strikeTime / wanted);
  const cuts: Cut[] = [];
  let at = 0;
  let from = strikeTime - wanted * squeeze;
  for (const p of plan) {
    const end = at + p.beats * beat;
    const to = from + p.beats * beat * p.speed * squeeze;
    cuts.push({ at, end, from, to, camera: p.camera });
    [at, from] = [end, to];
  }
  cuts[cuts.length - 1].to = strikeTime;
  cuts[cuts.length - 1].end = drop;

  // The ball is in the air for a whole number of beats, so it lands on one.
  const flight = goalTime - strikeTime;
  const beats = Math.min(Math.max(Math.round(flight / 0.6 / beat), 2), 4);
  const land = drop + beats * beat;
  const half = strikeTime + flight / 2;
  cuts.push({ at: drop, end: (drop + land) / 2, from: strikeTime, to: half, camera: "flight" });
  const net = Math.min(0.5 * beat, Math.max(duration - goalTime, 0));
  cuts.push({ at: (drop + land) / 2, end: land, from: half, to: goalTime, camera: "net" });
  cuts.push({ at: land, end: land + beat, from: goalTime, to: goalTime + net, camera: "net" });

  const party = Math.max(big ? 7 : 5, Math.ceil(6 / beat) - lead - beats);
  const length = land + party * beat;
  const rest = Math.max(duration - 0.05, goalTime + net);
  cuts.push({ at: land + beat, end: length, from: goalTime + net, to: Math.min(goalTime + net + (party - 1) * beat, rest), camera: "party" });
  return { beat, skip: track.dropBeat - lead, length, drop, land, name: land + beat, year: land + 2 * beat, points: land + 3 * beat, cuts };
}

/** Which cut is showing, and the moment of the goal it has reached. */
export function editAt(edit: Edit, seconds: number): { cut: Cut; t: number } {
  const cut = edit.cuts.find((c) => seconds < c.end) ?? edit.cuts[edit.cuts.length - 1];
  const u = Math.min(Math.max((seconds - cut.at) / (cut.end - cut.at), 0), 1);
  return { cut, t: cut.from + (cut.to - cut.from) * u };
}

/** Who hits the last ball. */
export function finisher(goal: Goal): string | undefined {
  const last = goal.ball[goal.ball.length - 1];
  const before = goal.ball[goal.ball.length - 2];
  return ("player" in last ? last.player : undefined) ?? (before?.type === "dribble" ? before.player : before?.receiver);
}
