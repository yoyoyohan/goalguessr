# GOAL GAME

A daily "guess the goal" soccer game. So far it has the animation engine, the movement checks, the draft goals, a preview of the game screens (3D stadium, clues, sticker album, trophies and sound) and the goal editor.

## Run it on your computer

1. Install Node.js 22 or newer from https://nodejs.org (choose the LTS version).
2. Open a terminal in this folder and run these two commands:

```
npm install
npm run dev
```

3. Open one of these in your browser:
   - http://localhost:3000/editor to correct goals
   - http://localhost:3000/lab/retro to play the game preview
   - http://localhost:3000/lab to watch every goal

Press Ctrl+C in the terminal to stop it.

## Correct a goal in the editor

1. Choose the goal at the top left. The official video plays beside the pitch where YouTube allows it. You can also press **Load a video file**. A file stays on your computer and is never uploaded.
2. If the video and the sketch are out of step, find the same moment in both and press **Line up here**.
3. Go to a moment on the timeline, then drag a player or the ball. **Undo** takes back a step.
   To turn a player, click them and drag the arrow beside them. **Face the ball here** makes them watch the ball.
4. Movement problems are listed on the right. Click one to jump to it.
5. Press **Save**. This writes the file in `goals/`.
6. When the sketch matches the video, press **Mark verified**, then **Save**. Moving anything later turns the goal back into a draft.

The editor is switched off on the live site.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run check:goals` | Checks the movement in every goal file and lists each problem with its goal, time and player |
| `npm test` | Runs the automatic tests |
| `npm run build:preview` | Packs the test page, the game preview and the editor into single files in `preview/` |

## Where things are

| Place | What it holds |
| --- | --- |
| `config/game.ts` | The game's name |
| `goals/` | One JSON file per goal. A new file appears in the test page, the preview and the editor by itself |
| `goals/archive/` | Older drafts, kept for comparison. The game never reads them |
| `lib/engine/` | The one engine that plays every goal, and the movement checks |
| `lib/goals/schema.ts` | The goal file format |
| `components/retro/` | The retro matchday design: every screen of the game, still a preview. See it at `/lab/retro` on your own computer |
| `lib/game/` | Name matching, scoring and the list of players the guess box suggests |
| `components/editor/`, `lib/editor/`, `app/editor/`, `app/api/editor/` | The goal editor and the part that saves goal files. Switched off on the live site |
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
- `players[].faces` sets which way a player faces between two times: `"ball"`, or degrees clockwise where 0 is towards the goal being attacked.
- `referenceStart` is the second in the official video where the sketch starts.
- `referenceEmbed: false` means the video's owner does not let it play on other sites, so the game shows no button for it.
- `review` lists what is confirmed and what still needs checking against footage.

- `celebration` holds a one-line `summary` and `look`, the moment the camera shows the scorer from the front. With it, players keep following their paths after the ball goes in. Without it, everyone eases to a stop.
- Celebration events for a player: `arms-wide`, `arms-up`, `fist`, `hug`, `shirt`, `knee-slide` and `lie-back`. Add `towards` to say where a standing player faces. `bicycle` is an overhead kick that meets the ball 0.45 seconds after it starts.

A player can also have `"foot": "left"` or `"right"`, which sets the foot the 3D figure kicks with.

`strikePose` is accepted, but the close-up drawing is not built yet.
