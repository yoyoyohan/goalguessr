import { PITCH } from "../engine/pitch";
import { type Goal, goalSchema } from "../goals/schema";
import { DEMO } from "../three/demo";

/** Where a shot is going on the goal line, in metres. `pace` runs from 0 to 1. `curve` is the bend in metres, and a positive one swings out to the right first. */
export type Aim = { x: number; height: number; pace: number; curve: number };
export type Outcome = "goal" | "saved" | "over" | "wide" | "post";
export type Shot = Aim & { outcome: Outcome; /** Where the keeper goes. */ dive: number };

const MIDDLE = (PITCH.leftPost + PITCH.rightPost) / 2;
const HALF = (PITCH.rightPost - PITCH.leftPost) / 2;
const BALL = 0.11;
/** How far either side of where they dive a keeper covers, and how high. */
const REACH = 0.95;
/** Nobody gets to a ball this far from the middle, or this high. */
const CORNER = 3.05;
const TOP = 1.95;

/** What happens to a shot. The keeper picks a side: hard, bent shots are read less often. */
export function takeShot(aim: Aim, random: () => number = Math.random): Shot {
  const off = aim.x - MIDDLE;
  const read = random() < 0.62 - 0.27 * aim.pace - 0.05 * Math.min(Math.abs(aim.curve), 2);
  const guess = read ? off + (random() - 0.5) * 1.3 : (random() < 0.3 ? 0 : off > 0 ? -1 : 1) * (1.4 + random() * 1.2);
  const dive = MIDDLE + Math.min(Math.max(guess, -2.7), 2.7);
  const outcome: Outcome =
    aim.height > PITCH.barHeight + BALL
      ? "over"
      : Math.abs(off) > HALF + BALL
        ? "wide"
        : aim.height > PITCH.barHeight - BALL || Math.abs(off) > HALF - BALL
          ? "post"
          : Math.abs(aim.x - dive) < REACH && Math.abs(off) < CORNER && aim.height < TOP
            ? "saved"
            : "goal";
  return { ...aim, outcome, dive };
}

/** Seconds of run-up before the ball is hit, and how long the whole clip lasts. */
export const RUN_UP = 1.15;
export const SHOT_LENGTH = 4.4;

/** The penalty as a goal file, so that the same engine plays it. Without a shot, everyone waits. */
export function penaltyClip(shot?: Shot): Goal {
  const flight = shot ? 0.85 - 0.42 * shot.pace : 0.6;
  const hit = RUN_UP + flight;
  const end = SHOT_LENGTH;
  const { x, height, curve, outcome, dive } = shot ?? { x: MIDDLE, height: 0.5, curve: 0, outcome: "goal" as const, dive: MIDDLE };
  const side = Math.sign(dive - MIDDLE) || 1;
  const still = Math.abs(dive - MIDDLE) < 0.8;
  const peak = (h: number) => Math.max(h, 0.25);
  const from: [number, number] = [34, 11];
  const base = { type: "shot" as const, from: RUN_UP, player: "taker", curve };
  const ball: Goal["ball"] = [{ type: "loose", from: 0, to: RUN_UP, path: [from, from] }];
  if (!shot || outcome === "goal") ball.push({ ...base, to: hit, path: [from, [x, 0]], height: peak(height), endHeight: height });
  else if (outcome === "saved")
    ball.push(
      { ...base, to: hit, path: [from, [x, 0.7]], height: peak(height), endHeight: height },
      { type: "loose", from: hit, to: end, path: [[x, 0.7], [x + side * 3.4, 4.6]], height: Math.max(height, 0.4), startHeight: height, endHeight: 0 },
    );
  else if (outcome === "post")
    ball.push(
      { ...base, to: hit, path: [from, [x, 0.05]], height: peak(height), endHeight: height },
      { type: "loose", from: hit, to: end, path: [[x, 0.05], [x + (MIDDLE - x) * 0.6 + 1, 8]], height: height + 0.2, startHeight: height, endHeight: 0 },
    );
  else {
    // Carries on in the same line, past the goal and into the crowd.
    const on = 2.1;
    ball.push({ ...base, to: RUN_UP + flight * on, path: [from, [34 + (x - 34) * on, 11 - 11 * on]], curve: 0, height: height * on * 0.8, endHeight: height * on * 0.8 });
    ball.push({ type: "loose", from: RUN_UP + flight * on, to: end, path: [[34 + (x - 34) * on, 11 - 11 * on], [34 + (x - 34) * on, 10 - 11 * on]], height: height * on * 0.8, startHeight: height * on * 0.8, endHeight: 0 });
  }
  const happy = outcome === "goal" && shot;
  return goalSchema.parse({
    ...DEMO,
    id: "penalty",
    duration: end,
    strikeTime: RUN_UP,
    players: [
      {
        ...DEMO.players[0],
        path: shot
          ? [
              { t: 0, x: 32, y: 15.2 }, { t: 0.15, x: 32.05, y: 15 }, { t: 0.7, x: 32.9, y: 13.1 }, { t: RUN_UP, x: 33.55, y: 11.55 }, { t: RUN_UP + 0.5, x: 34, y: 10.4 },
              ...(happy ? [{ t: 2.7, x: 35.6, y: 11.4 }, { t: end, x: 37, y: 13.4 }] : [{ t: end, x: 34.2, y: 10.2 }]),
            ]
          : [{ t: 0, x: 32, y: 15.2 }],
        events: happy ? [{ t: hit + 0.35, type: "arms-up", duration: end - hit - 0.4 }] : [],
      },
      {
        ...DEMO.players[1],
        path: !shot || still ? [{ t: 0, x: 34, y: 0.45 }] : [{ t: 0, x: 34, y: 0.45 }, { t: RUN_UP - 0.05, x: 34, y: 0.5 }, { t: hit, x: dive - side * 1.05, y: 0.75 }, { t: end, x: dive - side * 0.95, y: 0.8 }],
        events: !shot ? [] : still ? [{ t: RUN_UP + 0.05, type: "jump", duration: 0.7 }] : [{ t: RUN_UP - 0.02, type: "dive", towards: [dive + side * 2, 0.75], duration: 1.7 }],
      },
    ],
    ball,
  });
}

/** Behind the taker, wide enough for the whole goal on any screen. */
export function shooterView(aspect: number) {
  const eye: [number, number, number] = [34, 3.1, 24];
  const look: [number, number, number] = [34, 1.7, 0];
  const across = Math.atan(6.6 / eye[2]);
  const lens = Math.min(Math.max((Math.atan(Math.tan(across) / aspect) * 360) / Math.PI, 24), 58);
  return { eye, look, lens };
}

/** The spot on the goal line under a point of the picture. `u` and `v` run from -1 to 1, right and up. */
export function onGoalLine(u: number, v: number, aspect: number) {
  const { eye, look, lens } = shooterView(aspect);
  const [dy, dz] = [look[1] - eye[1], look[2] - eye[2]];
  const long = Math.hypot(dy, dz);
  const forward = [dy / long, dz / long];
  const half = Math.tan((lens * Math.PI) / 360);
  // Up is at right angles to where the camera points.
  const y = forward[0] - forward[1] * v * half;
  const z = forward[1] + forward[0] * v * half;
  const far = z < -0.01 ? -eye[2] / z : 0;
  return { x: eye[0] + u * half * aspect * far, height: far ? eye[1] + y * far : 8 };
}

export type Dot = { x: number; y: number; t: number };
/** Turns a finger's path into a shot. It is hit where the finger lets go, harder for a faster swipe, and bends the way the swipe did. */
export function readSwipe(dots: Dot[], width: number, height: number): Aim {
  const [a, b] = [dots[0], dots[dots.length - 1]];
  const at = onGoalLine((b.x / width) * 2 - 1, 1 - (b.y / height) * 2, width / height);
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const tap = long < 14;
  const speed = long / height / Math.max((b.t - a.t) / 1000, 0.05);
  let bow = 0;
  for (const d of dots) {
    // How far to the right of the straight line, as the shooter sees it.
    const off = tap ? 0 : ((d.x - a.x) * -(b.y - a.y) + (d.y - a.y) * (b.x - a.x)) / long;
    if (Math.abs(off) > Math.abs(bow)) bow = off;
  }
  return {
    x: Math.min(Math.max(at.x, 26), 42),
    // Fingers carry on past where they aimed, so a little too high still counts as the top corner.
    height: Math.max(at.height > 2.1 ? Math.min(2.1 + (at.height - 2.1) * 0.35, 5) : at.height, BALL),
    pace: tap ? 0.5 : Math.min(Math.max(speed / 2.2, 0.1), 1),
    curve: tap ? 0 : Math.min(Math.max((bow / long) * 6, -1.6), 1.6),
  };
}
