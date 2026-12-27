# GOAL GAME

A daily "guess the goal" soccer game. It has a 3D animation engine, movement checks, the goal editor and the full set of game screens. The game still runs only on your own computer, because the answers are in the page until guesses are checked on a server.

## Run it on your computer

1. Install Node.js 22 or newer from https://nodejs.org (choose the LTS version).
2. Open a terminal in this folder and run these two commands:

```
npm install
npm run dev
```

3. Open one of these in your browser:
   - http://localhost:3000 to play
   - http://localhost:3000/editor to correct goals
   - http://localhost:3000/lab to watch every goal

Press Ctrl+C in the terminal to stop it.

## Ways to play

| Mode | How it works |
| --- | --- |
| Today's five | Five guesses a goal, with a clue after each miss. The only mode that counts towards the streak |
| Stoppage time | Four names to pick from and a 45-second clock that right answers add to |
| Golden goal | Four names, and one miss ends it |
| Themes | Sets of three to five goals. Each can be played once, and its goals turn up nowhere else |
| Quick eye | Five goals in slow motion. The sooner you name the scorer, the more it is worth |
| What happens next? | The picture stops before the shot, and you say which part of the goal it goes in |
| Past matchdays | Days you missed, up to two weeks back |
| Live duel | Two players see the same goal at the same time. The first to name the scorer wins it |
| Sent duel | Play five goals, then send a code that holds them and your score. It needs no server and gives no names away |
| Draw the goal | A room for 2 to 10 friends. One draws a famous goal live, the rest race to name the scorer. The artist can watch the goal while drawing |

Today's goals never turn up in another mode until today's game is finished. Points from every mode raise the player's rank, which unlocks balls and shot lines in the locker.

A right answer plays a highlight replay cut to music. `lib/game/edit.ts` works out the cuts from each goal's `strikeTime`, so new goals get one with no extra work. The music in `lib/game/music.ts` is made in code.

### Songs

`MUSIC.md` lists the songs wanted for the replays and whether each one is licensed. No song file belongs in this repository until its licence is confirmed there.

To add a licensed song, install ffmpeg and run `npm run add:song -- "path/to/song.mp3"`. It finds the drop, saves the part the replay needs in `public/music/` and prints a line for `config/songs.ts`. Fill in the title, artist and licence there. If the drop is wrong, run it again with the right second at the end. The game never plays a song that has no licence filled in.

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
| `components/retro/` | The retro matchday design: every screen of the game |
| `lib/game/` | The rules: name matching, scoring, the modes, ranks, challenge codes, sound and the highlight replay |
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

## How the goals are shared out

`lib/game/bank.ts` puts every goal in one place only, so no mix of modes ever reaches them all:

- **Themes** are listed by goal id in `config/themes.ts`. Add one there once its goals are in the bank.
- **Daily** goals are dealt five a day, and are what past matchdays use.
- **Arcade** goals are the small set behind the quick modes, duels and drawing rooms.
- **Held** goals are never shown to anyone.

The last three depend only on a goal's id, so adding goals does not move the old ones. "One go" is remembered in the browser. Clearing the browser's data resets it, until there are accounts or a server.

## Live duels and penalties

`lib/duel/session.ts` runs a live duel over the same rooms as Draw the goal. The host's browser keeps the score. Each player's time is measured from when the goal started on their own screen, so a slow connection does not lose you the goal.

`lib/game/shootout.ts` turns a swipe into a shot, decides whether it goes in, and writes it as a goal file for the normal 3D engine to play.

## Draw the goal

`lib/draw/rules.ts` holds the rules, `session.ts` one player's side of a room, and `components/retro/Draw.tsx` the screens. The host's browser runs the rules. Only the artist's browser is told which goal it is, so it judges the guesses, and nobody else is sent the answer until the turn ends.

Players reach each other through the small `Room` type in `lib/draw/room.ts`. It has two versions: the preview's own live connection, and tabs of one browser for trying it on your computer. **The live site needs a third, using a service that passes messages between players.** Until one is chosen, the live site says that drawing rooms aren't open.

`PAST_MATCHDAYS_OPEN` in `config/game.ts` is where past matchdays can be closed once there is a way to pay for them. Nothing is charged for now.

## Balls and the locker

`lib/three/ball.ts` works out each ball's panels from the solid it is based on: 18 strips, 32, 12, 8 or 6 panels. `lib/three/player.ts` builds the player's own figure, and `lib/game/outfit.ts` lists the patterns, colours, boots and hair. The constructions are real. The artwork, names, kits and boots are our own, because real ones belong to their makers and clubs.
