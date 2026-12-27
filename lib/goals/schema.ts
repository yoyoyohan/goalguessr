import { z } from "zod";

const time = z.number().min(0);
const xy = z.tuple([z.number(), z.number()]);

const pathPoint = z.strictObject({
  t: time,
  x: z.number(),
  y: z.number(),
  /** A hard cut: slow down, change direction, accelerate away. Never smoothed into a curve. */
  sharp: z.boolean().optional(),
});

const playerEvent = z.strictObject({
  t: time,
  type: z.enum([
    "lunge", "slide", "fall", "jump", "turn", "feint", "dive", "bicycle",
    // Celebrations. With `towards`, a player who is standing still faces that spot.
    "arms-wide", "arms-up", "fist", "hug", "shirt", "knee-slide", "lie-back", "backflip",
  ]),
  towards: xy.optional(),
  /** Seconds. Each motion has a sensible default. */
  duration: z.number().positive().optional(),
  /** Which way round a turn goes, seen from above. */
  spin: z.enum(["clockwise", "anticlockwise"]).optional(),
  /** Marks real contact, so the overlap check allows it. */
  tackle: z.boolean().optional(),
});

/** For this stretch the player faces the ball, or a set direction, whichever way they are moving. */
const face = z.strictObject({
  from: time,
  to: time,
  /** "ball", or degrees clockwise seen from above. 0 is towards the goal being attacked. */
  at: z.union([z.literal("ball"), z.number()]),
});

const player = z.strictObject({
  id: z.string().min(1),
  side: z.enum(["attack", "defend"]),
  role: z.enum(["keeper", "field"]).optional(),
  label: z.string(),
  /** The foot this player uses for touches and shots. Right if left out. */
  foot: z.enum(["left", "right"]).optional(),
  key: z.boolean(),
  path: z.array(pathPoint).min(1),
  events: z.array(playerEvent).optional(),
  /** Which way the player faces. Outside these stretches it is worked out from how they move. */
  faces: z.array(face).optional(),
});

/** Where the ball was, read from footage: seconds, x, y and height in metres. */
const trackPoint = z.tuple([time, z.number(), z.number(), z.number().min(0)]);

const segmentBase = {
  from: time,
  to: time,
  /** The exact ball path. When it is there the ball follows it, and the built-in ball physics is not used. */
  track: z.array(trackPoint).min(2).optional(),
};
const flight = {
  ...segmentBase,
  /** Start point, optional points in between, end point. */
  path: z.array(xy).min(2),
  /** Largest sideways bend in metres. Positive bulges to the right of the direction of travel. */
  curve: z.number().optional(),
  /** Peak height in metres. */
  height: z.number().min(0).optional(),
  startHeight: z.number().min(0).optional(),
  endHeight: z.number().min(0).optional(),
  /** Who hits it. If left out, whoever had the ball just before. */
  player: z.string().optional(),
  /** Who it arrives at. If left out, whoever has the ball next. */
  receiver: z.string().optional(),
};

const ballSegment = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("dribble"),
    ...segmentBase,
    player: z.string(),
    touches: z.array(z.strictObject({ t: time, x: z.number(), y: z.number() })).min(1),
  }),
  z.strictObject({ type: z.literal("pass"), ...flight }),
  z.strictObject({ type: z.literal("cross"), ...flight }),
  z.strictObject({
    type: z.literal("shot"),
    ...flight,
    hits: z.enum(["left-post", "right-post", "bar"]).optional(),
  }),
  z.strictObject({ type: z.literal("loose"), ...flight }),
]);

export const goalSchema = z.strictObject({
  id: z.string().min(1),
  status: z.enum(["draft", "verified"]),
  difficulty: z.number().int().min(1).max(5),
  scorer: z.string().min(1),
  acceptedAnswers: z.array(z.string()).min(1),
  attackingTeam: z.string(),
  defendingTeam: z.string(),
  competition: z.string(),
  stage: z.string(),
  year: z.number().int(),
  finalScore: z.string(),
  tags: z.array(z.string()),
  referenceUrl: z.string(),
  /** The moment in the reference video, in seconds, that matches the start of the clip. */
  referenceStart: time.optional(),
  /** False when the video's owner does not let other sites play it. */
  referenceEmbed: z.boolean().optional(),
  duration: z.number().positive(),
  strikeTime: time,
  strikePose: z
    .enum(["volley", "diving-header", "standing-header", "bicycle", "chip", "toe-poke", "backheel"])
    .optional(),
  /** What happens after the ball goes in. Without this everyone eases to a stop. */
  celebration: z
    .strictObject({
      summary: z.string(),
      /** The moment the camera swings round to show from the front. */
      look: time.optional(),
    })
    .optional(),
  /** x defaults to the middle of the pitch. zoom 1 shows the full width. */
  camera: z
    .array(z.strictObject({ t: time, x: z.number().optional(), y: z.number(), zoom: z.number().positive() }))
    .min(1),
  players: z.array(player).min(1),
  ball: z.array(ballSegment).min(1),
  /** Editor-only notes. Never sent to players. */
  review: z
    .strictObject({ unsure: z.array(z.string()), confirmed: z.array(z.string()).optional() })
    .optional(),
});

export type Goal = z.infer<typeof goalSchema>;
export type Track = NonNullable<Goal["ball"][number]["track"]>;
export type GoalPlayer = Goal["players"][number];
export type PlayerEvent = NonNullable<GoalPlayer["events"]>[number];
export type Face = NonNullable<GoalPlayer["faces"]>[number];
export type BallSegment = Goal["ball"][number];
export type PathPoint = GoalPlayer["path"][number];
