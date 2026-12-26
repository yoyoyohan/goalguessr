# GOAL GAME

A daily "guess the goal" soccer game. Phase 1 is done: the animation engine, the movement checks and three draft goals.

## Run it on your computer

1. Install Node.js 22 or newer from https://nodejs.org (choose the LTS version).
2. Open a terminal in this folder and run these two commands:

```
npm install
npm run dev
```

3. Open http://localhost:3000/lab in your browser.

Press Ctrl+C in the terminal to stop it.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run check:goals` | Checks the movement in every goal file and lists each problem with its goal, time and player |
| `npm test` | Runs the automatic tests |
| `npm run build:preview` | Packs the test page into one file, `preview/index.html` |

## Where things are

| Place | What it holds |
| --- | --- |
| `config/game.ts` | The game's name |
| `goals/` | One JSON file per goal |
| `goals/archive/` | Older drafts, kept for comparison. The game never reads them |
| `lib/engine/` | The one engine that plays every goal, and the movement checks |
| `lib/goals/schema.ts` | The goal file format |
| `components/retro/` | The retro matchday design: every screen of the game, still a preview. See it at `/lab/retro` on your own computer |
| `lib/game/` | Name matching, scoring and the list of players the guess box suggests |
| `lib/three/` | The 3D view: figures, ball, goal and camera, drawn with Three.js from the same goal files |
| `app/lab/` | The movement test page. It shows answers, so it is switched off on the live site |

## Extra fields in the goal format

These are optional additions to the format in the brief.

- `camera[].x` moves the camera sideways.
- `players[].role: "keeper"` draws arms and keeps the player facing the ball.
- `events[].type: "dive"`, `duration`, `spin`, and `tackle: true`, which marks real contact for the overlap check.
- `ball[].player` and `ball[].receiver` say who hits the ball and who gets it.
- `ball[].startHeight` and `endHeight` are in metres. `curve` is the widest sideways bend in metres, and positive bends to the right.
- `ball[].hits` is `left-post`, `right-post` or `bar`.
- `ball[].track` is the exact ball path read from footage: a list of `[seconds, x, y, height]`. When it is there, the ball follows it and the built-in ball physics is not used.
- `review` lists what is confirmed and what still needs checking against footage.

- `celebration` holds a one-line `summary` and `look`, the moment the camera shows the scorer from the front. With it, players keep following their paths after the ball goes in. Without it, everyone eases to a stop.
- Celebration events for a player: `arms-wide`, `arms-up`, `fist`, `hug`, `shirt`, `knee-slide` and `lie-back`. Add `towards` to say where a standing player faces. `bicycle` is an overhead kick that meets the ball 0.45 seconds after it starts.

A player can also have `"foot": "left"` or `"right"`, which sets the foot the 3D figure kicks with.

`strikePose` is accepted, but the close-up drawing is not built yet.
