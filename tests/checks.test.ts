import { describe, expect, it } from "vitest";
import { checkGoal } from "../lib/engine/checks";
import { loadGoals } from "../lib/goals/load";
import { goalSchema, type Goal } from "../lib/goals/schema";

/** A tiny goal that passes. Each test breaks one thing. */
function simple(): Goal {
  return goalSchema.parse({
    id: "simple", status: "draft", difficulty: 1, scorer: "A", acceptedAnswers: ["A"],
    attackingTeam: "X", defendingTeam: "Y", competition: "C", stage: "S", year: 2000,
    finalScore: "X 1-0 Y", tags: [], referenceUrl: "", duration: 5, strikeTime: 3,
    camera: [{ t: 0, y: 20, zoom: 1 }],
    players: [
      { id: "passer", side: "attack", label: "", key: true, path: [{ t: 0, x: 20, y: 30 }] },
      { id: "scorer", side: "attack", label: "", key: true, path: [{ t: 0, x: 34, y: 27 }, { t: 1, x: 34, y: 25.6 }, { t: 2, x: 34, y: 19.6 }, { t: 3, x: 34, y: 13.6 }] },
      { id: "def", side: "defend", label: "", key: true, path: [{ t: 0, x: 40, y: 20 }] },
    ],
    ball: [
      { type: "pass", from: 0, to: 1, path: [[20.4, 30], [34, 25]], player: "passer", receiver: "scorer" },
      { type: "dribble", from: 1, to: 3, player: "scorer", touches: [{ t: 1, x: 34, y: 25 }, { t: 2, x: 34, y: 19 }] },
      { type: "shot", from: 3, to: 3.6, path: [[34, 13], [35, 0]] },
    ],
  });
}

type Pass = Extract<Goal["ball"][number], { type: "pass" }>;
type Shot = Extract<Goal["ball"][number], { type: "shot" }>;
type Dribble = Extract<Goal["ball"][number], { type: "dribble" }>;

const broken: [string, string, string, (g: Goal) => void][] = [
  ["a player running over 10 m/s", "player-speed", "def", (g) => (g.players[2].path = [{ t: 0, x: 40, y: 20 }, { t: 2, x: 62, y: 20 }])],
  ["a teleporting player", "teleport", "def", (g) => (g.players[2].path = [{ t: 0, x: 40, y: 20 }, { t: 1, x: 40, y: 20 }, { t: 1.1, x: 50, y: 20 }])],
  ["a ball over 40 m/s", "ball-speed", "ball", (g) => ((g.ball[2] as Shot).to = 3.25)],
  ["a ball too far from the dribbler", "dribble-distance", "scorer", (g) => ((g.ball[1] as Dribble).touches[1].y = 14)],
  ["a shot far from the hitter", "strike-distance", "scorer", (g) => (g.players[1].path[3].y = 15)],
  ["a pass far from the receiver", "receive-distance", "scorer", (g) => (g.players[1].path[1].y = 27)],
  ["a pass far from the passer", "strike-distance", "passer", (g) => (g.players[0].path[0].x = 17)],
  ["a ball outside the posts", "goal", "scorer", (g) => ((g.ball[2] as Shot).path[1] = [38, 0])],
  ["a ball over the bar", "goal", "scorer", (g) => ((g.ball[2] as Shot).height = 2.6)],
  ["a ball that stops short", "goal", "scorer", (g) => ((g.ball[2] as Shot).path[1] = [34, 2])],
  ["two players in one spot", "overlap", "passer and def", (g) => (g.players[2].path = [{ t: 0, x: 20.1, y: 30 }])],
  ["a ball that jumps", "ball-jump", "ball", (g) => ((g.ball[0] as Pass).path[1] = [34, 26])],
  ["a wrong strikeTime", "structure", "ball", (g) => (g.strikeTime = 2)],
  ["an unknown player", "structure", "ghost", (g) => ((g.ball[1] as Dribble).player = "ghost")],
];

describe("movement checks", () => {
  it("accepts a sound goal", () => expect(checkGoal(simple())).toEqual([]));

  it.each(broken)("rejects %s", (_, rule, player, breakIt) => {
    const g = simple();
    breakIt(g);
    const found = checkGoal(g).find((p) => p.rule === rule && p.player === player);
    expect(found).toBeDefined();
    expect(found).toMatchObject({ goal: "simple", t: expect.any(Number) });
  });

  it("allows contact that is marked as a tackle", () => {
    const g = simple();
    g.players[2].path = [{ t: 0, x: 22, y: 30 }, { t: 1, x: 20.1, y: 30 }, { t: 1.5, x: 20.1, y: 30 }, { t: 2.5, x: 24, y: 30 }];
    expect(checkGoal(g).some((p) => p.rule === "overlap")).toBe(true);
    g.players[2].events = [{ t: 0.9, type: "slide", tackle: true }];
    expect(checkGoal(g).some((p) => p.rule === "overlap")).toBe(false);
  });
});

describe("goal files", () => {
  it.each(loadGoals().map((g) => [g.id, g] as const))("%s passes every check", (_, g) => expect(checkGoal(g)).toEqual([]));
  it.each(loadGoals().map((g) => [g.id, g] as const))("%s lists what needs checking", (_, g) => expect(g.review?.unsure.length).toBeGreaterThan(0));
});
