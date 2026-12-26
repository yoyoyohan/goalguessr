"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_NAME } from "@/config/game";
import { GoalStage } from "@/components/GoalStage";
import { isCorrect, suggest } from "@/lib/game/match";
import { PLAYERS } from "@/lib/game/players";
import { badges } from "@/lib/game/badges";
import { cluesFor } from "@/lib/game/clues";
import { dayNumber, goalsFor } from "@/lib/game/schedule";
import { isMuted, setMuted, sound, wake } from "@/lib/game/sound";
import { MAX_GUESSES, points, type Round, shareText, total } from "@/lib/game/score";
import { clipUrl, watchUrl } from "@/lib/goals/reference";
import type { Goal } from "@/lib/goals/schema";
import { Album } from "./Album";
import { CardArt } from "./art";
import { HomeScene } from "./HomeScene";
import { Clues, Countdown, Dots, Flip, GoalMoment, outcome, Tilt } from "./parts";
import { type Day, loadAlbum, loadDays, loadNight, loadProgress, localDate, saveDay, saveNight, saveProgress, saveSticker, type Sticker, streak } from "./storage";
import { Trophy } from "./Trophy";

type Page = "today" | "album" | "stats" | "how";
const ICONS: Record<Page, string> = {
  today: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5 3.8 2.8-1.5 4.4H9.7l-1.5-4.4L12 8Zm0-5v5m8.6 1.2-4.8 1.6m1.5 8.5-3-4.1m-7.6 4.1 3-4.1M3.4 9.2l4.8 1.6",
  album: "M5 3h11l3 3v15H5zM9 8h6v6H9zM9 18h6",
  stats: "M4 21V11h4v10M10 21V4h4v17M16 21v-7h4v7M2 21h20",
  how: "M3 9h10l2-3h6v6h-2.5A6 6 0 1 1 7 9.5M10 14.5h.01",
};
const LABELS: Record<Page, string> = { today: "Today", album: "Album", stats: "My stats", how: "How to play" };
/** The first day of the preview. The real one is set at launch. */
const FIRST_DAY = "2026-12-25";
const matchday = () => Math.max(dayNumber(localDate()) - dayNumber(FIRST_DAY), 1);

/**
 * `goals` is every goal in the album. Today's five are dealt from it.
 * `clips` plays the official video inside the page. Some places the preview is shown do not allow that, so there it is a link.
 */
export function RetroGame({ goals: all, clips = true }: { goals: Goal[]; clips?: boolean }) {
  const [page, setPage] = useState<Page>("today");
  const [playing, setPlaying] = useState(false);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [night, setNight] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const goals = useMemo(() => goalsFor(all, localDate()), [all]);
  useEffect(() => {
    setDays(loadDays());
    setStickers(loadAlbum());
    setRounds(loadProgress());
    setNight(loadNight());
    setQuiet(isMuted());
  }, []);
  const finished = rounds.length === goals.length;

  const go = (next: Page) => {
    setPage(next);
    setPlaying(false);
    sound.crowd(false);
    window.scrollTo(0, 0);
  };
  const play = () => {
    wake();
    sound.whistle();
    sound.crowd(true);
    setPlaying(true);
    window.scrollTo(0, 0);
  };
  const played = (next: Round[]) => {
    setRounds(next);
    saveProgress(next);
    const round = next[next.length - 1];
    if (round?.solved) setStickers(saveSticker({ id: goals[next.length - 1].id, misses: round.misses }));
  };
  const finish = (next: Round[]) => {
    setDays(saveDay({ date: localDate(), rounds: next }));
    go("today");
  };
  const mute = () => {
    wake();
    setMuted(!quiet);
    setQuiet(!quiet);
  };
  const lights = () => {
    saveNight(!night);
    setNight(!night);
  };

  if (playing) return <Match clips={clips} goals={goals} rounds={rounds} setRounds={played} onFinish={finish} onLeave={() => go("today")} night={night} quiet={quiet} onMute={mute} />;

  return (
    <div className={`retro ${night ? "night" : ""} ${page === "today" && !finished ? "" : "inside"}`}>
      <header className="top">
        <button className="logo" onClick={() => go("today")}>
          {GAME_NAME}
        </button>
        <nav aria-label="Main">
          {(Object.keys(LABELS) as Page[]).map((p) => (
            <button key={p} aria-current={page === p ? "page" : undefined} onClick={() => go(p)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICONS[p]} />
              </svg>
              {LABELS[p]}
            </button>
          ))}
        </nav>
        <span className="switches">
          <button aria-pressed={night} onClick={lights} aria-label="Floodlights" title="Floodlights">
            <Icon name={night ? "moon" : "sun"} />
          </button>
          <button aria-pressed={!quiet} onClick={mute} aria-label="Sound" title="Sound">
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      {page === "album" ? (
        <Album goals={all} stickers={stickers} badges={badges(days, stickers.length, streak(days))} night={night} />
      ) : page === "stats" ? (
        <Stats days={days} />
      ) : page === "how" ? (
        <How onPlay={() => { go("today"); if (!finished) play(); }} />
      ) : finished ? (
        <Results rounds={rounds} days={days} onAlbum={() => go("album")} onAgain={() => { setRounds([]); play(); }} />
      ) : (
        <Home goals={goals.length} rounds={rounds} night={night} onPlay={play} />
      )}
    </div>
  );
}

const GLYPHS = {
  sun: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  mute: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5",
};

function Icon({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={GLYPHS[name]} />
    </svg>
  );
}

function Home({ goals, rounds, night, onPlay }: { goals: number; rounds: Round[]; night: boolean; onPlay: () => void }) {
  return (
    <main className="home">
      <HomeScene night={night} />
      <div className="intro">
        <h1>{GAME_NAME}</h1>
        <p>Five famous goals, redrawn. Who scored them?</p>
        <button className="kick" onClick={onPlay}>
          {rounds.length ? `Carry on with goal ${rounds.length + 1}` : "Kick off"}
        </button>
        <dl className="board">
          <div>
            <dt>Matchday</dt>
            <dd>
              <Flip value={String(matchday()).padStart(3, "0")} />
            </dd>
          </div>
          <div>
            <dt>Goals</dt>
            <dd>
              <Flip value={String(goals)} />
            </dd>
          </div>
          <div>
            <dt>Next game in</dt>
            <dd>
              <Countdown />
            </dd>
          </div>
        </dl>
      </div>
    </main>
  );
}

type MatchProps = { clips: boolean; goals: Goal[]; rounds: Round[]; setRounds: (r: Round[]) => void; onFinish: (r: Round[]) => void; onLeave: () => void; night: boolean; quiet: boolean; onMute: () => void };

function Match({ clips, goals, rounds, setRounds, onFinish, onLeave, night, quiet, onMute }: MatchProps) {
  const [index, setIndex] = useState(Math.min(rounds.length, goals.length - 1));
  const [misses, setMisses] = useState(0);
  const [phase, setPhase] = useState<"guess" | "goal" | "result">("guess");
  const [note, setNote] = useState("");
  const [real, setReal] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const goal = goals[index];
  const goalTime = goal.ball[goal.ball.length - 1].to;
  const guessing = phase === "guess";
  const round = rounds[index];
  const root = useRef<HTMLDivElement>(null);

  // Keep the guess box above the phone keyboard.
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => {
      root.current?.style.setProperty("--screen", `${v.height}px`);
      root.current?.classList.toggle("short", v.height < 560);
      if (v.height < 560) window.scrollTo(0, 0);
    };
    fit();
    v.addEventListener("resize", fit);
    return () => v.removeEventListener("resize", fit);
  }, []);

  const end = (r: Round) => {
    setReplaying(false);
    if (r.solved) sound.goal(r.misses === 0);
    else sound.miss();
    setRounds([...rounds, r]);
    setPhase(r.solved ? "goal" : "result");
    window.scrollTo(0, 0);
  };
  const clues = useMemo(() => cluesFor(goal), [goal]);
  const strike = useCallback(() => sound.kick(), []);
  const guess = (name: string | null) => {
    if (name !== null && isCorrect(name, goal.acceptedAnswers)) return end({ solved: true, misses });
    const m = misses + 1;
    setMisses(m);
    if (m === MAX_GUESSES) return end({ solved: false, misses: m });
    if (name === null) sound.card();
    else sound.miss();
    const clue = clues[m - 1];
    setReplaying(Boolean(clue.replay));
    setNote(`${name === null ? "Skipped." : `Not ${name}.`} New clue: ${clue.the}.`);
  };
  const done = useCallback(() => setPhase("result"), []);
  const advance = () => {
    if (index + 1 === goals.length) return onFinish(rounds);
    setIndex(index + 1);
    setMisses(0);
    setNote("");
    setPhase("guess");
    setReal(false);
    sound.whistle();
    window.scrollTo(0, 0);
  };

  return (
    <div className={`retro match inside ${night ? "night" : ""} ${guessing ? "" : "over"}`} ref={root}>
      <header className="scorebar">
        <button className="logo" onClick={onLeave} aria-label="Leave the game and go to the home screen">
          {GAME_NAME}
        </button>
        <Dots rounds={rounds} count={goals.length} current={index} />
        <span className="score">
          <small>Points</small>
          <Flip value={String(total(rounds)).padStart(2, "0")} label={`${total(rounds)} points`} />
          <button className="mute" aria-pressed={!quiet} aria-label="Sound" onClick={onMute}>
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      <main className="field">
        {real ? (
          <RealClip goal={goal} />
        ) : (
          <GoalStage goal={goal} simple names={phase === "result"} look={night ? "night" : "day"} onStrike={strike} from={replaying ? goalTime + 0.4 : guessing ? 0 : Math.max(goal.strikeTime - 2.5, 0)} until={guessing && !replaying ? goalTime + 0.9 : undefined} />
        )}
        <div className="desk">
          {guessing ? (
            <>
              <h2>Who scored it?</h2>
              <Clues clues={clues} open={misses} replaying={replaying} onReplay={() => setReplaying(!replaying)} key={goal.id} />
              <GuessBox key={`${goal.id}-box`} misses={misses} note={note} onGuess={guess} />
            </>
          ) : (
            phase === "result" && round && <ScorerCard goal={goal} round={round} last={index + 1 === goals.length} onNext={advance} clip={!clipUrl(goal) ? "none" : clips ? "here" : "link"} real={real} onReal={setReal} />
          )}
        </div>
      </main>
      {phase === "goal" && round && <GoalMoment round={round} onDone={done} />}
    </div>
  );
}

function GuessBox({ misses, note, onGuess }: { misses: number; note: string; onGuess: (name: string | null) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const options = useMemo(() => (open ? suggest(text, PLAYERS) : []), [open, text]);
  const worth = MAX_GUESSES - misses;

  const send = (name: string) => {
    if (!name.trim()) return input.current?.focus();
    setText("");
    setOpen(false);
    setActive(-1);
    onGuess(name.trim());
  };
  const pick = (name: string) => {
    setText(name);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (active >= 0 && options[active]) pick(options[active]);
    else send(text);
  };

  return (
    <form className="guess" onSubmit={submit}>
      <p className="note" role="status" key={misses}>
        {note || "Every miss turns over a clue."} <b>{worth === 1 ? "Last guess, worth 1 point." : `Worth ${worth} points now.`}</b>
      </p>
      <div className={`entry ${misses ? "shake" : ""}`} key={`e${misses}`}>
        {options.length > 0 && (
          <ul id="names" role="listbox" aria-label="Players">
            {options.map((name, i) => (
              <li key={name} id={`name-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => { e.preventDefault(); pick(name); }}>
                {name}
              </li>
            ))}
          </ul>
        )}
        <input
          ref={input}
          id="guess"
          role="combobox"
          aria-label="Name of the scorer"
          aria-expanded={options.length > 0}
          aria-controls="names"
          aria-activedescendant={active >= 0 ? `name-${active}` : undefined}
          placeholder="Player name"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (!options.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
            e.preventDefault();
            setActive((active + (e.key === "ArrowDown" ? 1 : options.length + (active < 0 ? 1 : 0) - 1)) % options.length);
          }}
        />
        <button className="shoot">Shoot</button>
        <button type="button" className="skip" onClick={() => { setText(""); onGuess(null); }}>
          {worth === 1 ? "Give up" : "Skip"}
        </button>
      </div>
    </form>
  );
}

/** YouTube's own player, untouched. Nothing is loaded from YouTube until the player asks for it. */
function RealClip({ goal }: { goal: Goal }) {
  return (
    <div className="stage real">
      <iframe src={clipUrl(goal)} title={`Official video: ${goal.finalScore}, ${goal.year}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      <a href={watchUrl(goal)} target="_blank" rel="noreferrer">
        Not playing? Open it on YouTube
      </a>
    </div>
  );
}

type CardProps = { goal: Goal; round: Round; last: boolean; onNext: () => void; clip: "none" | "here" | "link"; real: boolean; onReal: (on: boolean) => void };

function ScorerCard({ goal, round, last, onNext, clip, real, onReal }: CardProps) {
  const won = points(round);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <section className={`reveal ${round.solved ? "" : "lost"}`}>
      <Tilt><article className={`card ${round.solved && !round.misses ? "foil" : ""}`}>
        <CardArt solved={round.solved} />
        <div>
          <p>{round.solved ? (round.misses ? `Solved on guess ${round.misses + 1}` : "First try") : "It got past you"}</p>
          <h2>{goal.scorer}</h2>
          <dl>
            <dt>Match</dt>
            <dd>{goal.finalScore}</dd>
            <dt>Competition</dt>
            <dd>
              {goal.competition}, {goal.year}
            </dd>
          </dl>
        </div>
        <b className="won-points">{won ? `+${won}` : "0"}</b>
      </article></Tilt>
      <div className="actions">
        <button className="kick" ref={button} onClick={onNext}>
          {last ? "See your ticket" : "Next goal"}
        </button>
        {clip === "here" && (
          <button className="ghost" onClick={() => { onReal(!real); window.scrollTo(0, 0); }}>
            {real ? "Back to the sketch" : "Watch the real goal"}
          </button>
        )}
        {clip === "link" && (
          <a className="ghost" href={watchUrl(goal)} target="_blank" rel="noreferrer">
            Watch the real goal
          </a>
        )}
      </div>
    </section>
  );
}

function Results({ rounds, days, onAlbum, onAgain }: { rounds: Round[]; days: Day[]; onAlbum: () => void; onAgain: () => void }) {
  const [shared, setShared] = useState<"" | "copied" | "manual">("");
  const sum = total(rounds);
  const max = rounds.length * MAX_GUESSES;
  const text = shareText(GAME_NAME, matchday(), rounds, "[link]");
  const share = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setShared("copied");
    } catch {
      setShared("manual");
    }
  };
  const verdict = sum === max ? "A perfect day" : sum >= 18 ? "Top of the table" : sum >= 10 ? "Solid away point" : "Rebuilding season";
  return (
    <main className="page results">
      <Trophy metal={sum >= 18 ? "gold" : sum >= 10 ? "silver" : "bronze"} />
      <article className="ticket">
        <div className="stub">
          <h1>{verdict}</h1>
          <p className="total" aria-label={`${sum} out of ${max} points`}>
            {sum}
            <small>/{max}</small>
          </p>
          <Dots rounds={rounds} count={rounds.length} />
        </div>
        <div className="tear">
          <span>{GAME_NAME}</span>
          <strong>Matchday {matchday()}</strong>
          <span>
            Streak {streak(days)} {streak(days) === 1 ? "day" : "days"}
          </span>
          <i className="bars" aria-hidden="true" />
        </div>
      </article>
      <div className="actions">
        <button className="kick" onClick={share}>
          {shared === "copied" ? "Copied" : "Share result"}
        </button>
        <button className="ghost" onClick={onAlbum}>
          See your stickers
        </button>
        <button className="ghost" onClick={onAgain}>
          Play again
        </button>
      </div>
      {shared === "manual" && <pre>{text}</pre>}
      <div className="board wide">
        <div>
          <span>Next game in</span>
          <Countdown />
        </div>
      </div>
    </main>
  );
}

/** Shown until the player has finished a game, so the page is never empty. */
const SAMPLE: Day[] = [19, 14, 22, 9, 17, 25, 20, 16].map((n, i, all) => ({
  date: localDate(all.length - i),
  rounds: Array.from({ length: 5 }, (_, k) => {
    const p = Math.min(5, Math.max(0, Math.floor((n + k) / 5)));
    return { solved: p > 0, misses: 5 - p };
  }),
}));

function Stats({ days }: { days: Day[] }) {
  const sample = days.length === 0;
  const shown = sample ? SAMPLE : days;
  const all = shown.flatMap((d) => d.rounds);
  const best = Math.max(...shown.map((d) => total(d.rounds)));
  const rows = [
    ["First try", "first"],
    ["With clues", "helped"],
    ["Missed", "missed"],
  ].map(([label, kind]) => ({ label, kind, n: all.filter((r) => outcome(r) === kind).length }));
  const most = Math.max(...rows.map((r) => r.n), 1);
  return (
    <main className="page">
      <h1>My stats</h1>
      {sample && <p className="lead">These are example numbers. Finish today&apos;s game and yours take over.</p>}
      <dl className="board four">
        {[
          ["Played", shown.length],
          ["Streak", streak(shown)],
          ["Best day", best],
          ["Average", Math.round(total(all) / shown.length)],
        ].map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <Flip value={String(n).padStart(2, "0")} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="twocol">
        <section>
          <h2>How your goals went</h2>
          {rows.map((r) => (
            <div className="bar" key={r.kind}>
              <span>{r.label}</span>
              <i>
                <b className={r.kind} style={{ width: `${(r.n / most) * 100}%` }} />
              </i>
              <strong>{r.n}</strong>
            </div>
          ))}
        </section>
        <section>
          <h2>Recent form</h2>
          <ol className="form">
            {shown.slice(-8).map((d) => (
              <li key={d.date}>
                <b style={{ height: `${(total(d.rounds) / 25) * 100}%` }} />
                <span>{total(d.rounds)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}

function How({ onPlay }: { onPlay: () => void }) {
  return (
    <main className="page how">
      <h1>How to play</h1>
      <ol className="rules">
        <li>Watch the sketch. It is a real goal, redrawn from the match.</li>
        <li>Name the scorer. You get five guesses.</li>
        <li>Each miss turns over a clue and costs you a point. The first one replays the celebration.</li>
      </ol>
      <div className="twocol">
        <section>
          <h2>Points</h2>
          <ol className="ladder">
            {["First try", "After the celebration", "After the competition and year", "After the teams", "After the initials"].map((t, i) => (
              <li key={t}>
                <b>{5 - i}</b>
                {t}
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Reading the sketch</h2>
          <ul className="key">
            <li className="dark">Dark shirts attack</li>
            <li className="light">Red shirts with a white band defend</li>
            <li className="gold">Gold shirt is the goalkeeper</li>
            <li className="line">The pale blue line follows the ball</li>
          </ul>
        </section>
      </div>
      <button className="kick" onClick={onPlay}>
        Kick off
      </button>
    </main>
  );
}
