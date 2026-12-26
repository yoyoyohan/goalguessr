import { goalSchema } from "../goals/schema";

/** A made-up penalty for the home screen. It is no real goal, so it gives nothing away. */
export const DEMO = goalSchema.parse({
  id: "demo-penalty",
  status: "draft",
  difficulty: 1,
  scorer: "Nobody",
  acceptedAnswers: ["Nobody"],
  attackingTeam: "Home",
  defendingTeam: "Away",
  competition: "Demo",
  stage: "",
  year: 2000,
  finalScore: "",
  tags: [],
  referenceUrl: "",
  duration: 7.2,
  strikeTime: 1.75,
  camera: [{ t: 0, y: 12, zoom: 1 }],
  players: [
    {
      id: "taker", side: "attack", label: "", key: true, foot: "right",
      path: [
        { t: 0, x: 31.2, y: 17.4 }, { t: 0.45, x: 31.3, y: 17.2 }, { t: 1.1, x: 32.4, y: 14.4 }, { t: 1.75, x: 33.55, y: 11.55 },
        { t: 2.2, x: 34, y: 10.4 }, { t: 2.8, x: 35.2, y: 10.6 }, { t: 3.6, x: 37.4, y: 13.6 }, { t: 4.5, x: 38.3, y: 18 }, { t: 5.2, x: 38.2, y: 20.2 }, { t: 7.2, x: 38.1, y: 20.7 },
      ],
      events: [{ t: 2.9, type: "arms-wide", duration: 1.6 }, { t: 4.6, type: "knee-slide", duration: 2.6 }],
    },
    {
      id: "keeper", side: "defend", role: "keeper", label: "", key: true,
      path: [{ t: 0, x: 34, y: 0.4 }, { t: 1.6, x: 34, y: 0.5 }, { t: 2.2, x: 35.8, y: 0.8 }, { t: 7.2, x: 36, y: 0.9 }],
      events: [{ t: 1.75, type: "dive", towards: [37, 0.6], duration: 1.6 }],
    },
  ],
  ball: [
    { type: "loose", from: 0, to: 1.75, path: [[34, 11], [34, 11]] },
    { type: "shot", from: 1.75, to: 2.27, player: "taker", path: [[34, 11], [31.1, 0]], curve: 0.4, height: 1.9, endHeight: 1.7 },
  ],
});
