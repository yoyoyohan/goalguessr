"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoalStage } from "@/components/GoalStage";
import { GAME_NAME } from "@/config/game";
import type { Kit } from "@/lib/game/career";
import { cluesFor } from "@/lib/game/clues";
import { isCorrect, plain, suggest } from "@/lib/game/match";
import { PLAYERS } from "@/lib/game/players";
import { MAX_GUESSES, points, type Round, total } from "@/lib/game/score";
import { sound } from "@/lib/game/sound";
import { clipUrl, watchUrl } from "@/lib/goals/reference";
import type { Goal } from "@/lib/goals/schema";
import { CardArt } from "./art";
import { Edit } from "./Edit";
import { Icon } from "./icons";
import { Clues, Dots, Flip, Tilt } from "./parts";

type Props = {
  goals: Goal[];
  /** Rounds already played, and misses on the goal after them, when a game is picked up again. */
  played?: Round[];
  missed?: number;
  /** A line about the game, such as the score to beat. */
  about?: string;
  /** What the last button says. */
  last: string;
  clips: boolean;
  night: boolean;
  quiet: boolean;
  kit: Kit;
  onMiss?: (misses: number) => void;
  onRound: (rounds: Round[]) => void;
  onFinish: (rounds: Round[]) => void;
  onLeave: () => void;
  onMute: () => void;
};

/** A run of goals, each with five guesses and a clue after every miss. Used by every mode that is not against the clock. */
export function Match({ goals, played = [], missed = 0, about, last, clips, night, quiet, kit, onMiss, onRound, onFinish, onLeave, onMute }: Props) {
  const [rounds, setRounds] = useState(played);
  const [index, setIndex] = useState(Math.min(played.length, goals.length - 1));
  const [misses, setMisses] = useState(missed);
  const [tried, setTried] = useState<string[]>([]);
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
    if (r.solved) sound.right();
    else sound.miss();
    const next = [...rounds, r];
    setRounds(next);
    onRound(next);
    setPhase(r.solved ? "goal" : "result");
    window.scrollTo(0, 0);
  };
  const clues = useMemo(() => cluesFor(goal), [goal]);
  const strike = useCallback(() => sound.kick(), []);
  const guess = (name: string | null) => {
    if (name !== null && isCorrect(name, goal.acceptedAnswers)) return end({ solved: true, misses });
    // Typing the same wrong name twice is a slip, not a guess.
    if (name !== null && tried.includes(plain(name))) return setNote(`You already tried ${name}.`);
    if (name !== null) setTried([...tried, plain(name)]);
    const m = misses + 1;
    onMiss?.(m === MAX_GUESSES ? 0 : m);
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
    setTried([]);
    setNote("");
    setPhase("guess");
    setReal(false);
    sound.whistle();
    window.scrollTo(0, 0);
  };

  return (
    <div className={`retro match inside ${night ? "night" : ""} ${guessing ? "" : "over"}`} ref={root}>
      <header className="scorebar">
        <button className="logo" onClick={onLeave} aria-label={`Leave the game and go back to the start of ${GAME_NAME}`}>
          <Icon name="back" />
          <span>{GAME_NAME}</span>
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
        {phase === "goal" ? (
          <div className="stage" />
        ) : real ? (
          <RealClip goal={goal} />
        ) : (
          <GoalStage goal={goal} simple names={phase === "result"} look={night ? "night" : "day"} kit={kit} onStrike={strike} from={replaying ? goalTime + 0.4 : guessing ? 0 : Math.max(goal.strikeTime - 2.5, 0)} until={guessing && !replaying ? goalTime + 0.9 : undefined} />
        )}
        <div className="desk">
          {guessing ? (
            <>
              <h2>Who scored it?</h2>
              {about && <p className="about">{about}</p>}
              <Clues clues={clues} open={misses} replaying={replaying} onReplay={() => setReplaying(!replaying)} key={goal.id} />
              <GuessBox key={`${goal.id}-box`} misses={misses} note={note} onGuess={guess} />
            </>
          ) : (
            phase === "result" && round && <ScorerCard goal={goal} round={round} next={index + 1 === goals.length ? last : "Next goal"} onNext={advance} clip={!clipUrl(goal) ? "none" : clips ? "here" : "link"} real={real} onReal={setReal} />
          )}
        </div>
      </main>
      {phase === "goal" && round && <Edit goal={goal} round={round} turn={index} night={night} kit={kit} onDone={done} />}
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

/** How good the finish was, by the number of misses first. */
const FINISH = ["Top corner, first try", "In off the post", "Took a deflection", "Scrambled over the line", "Stoppage-time winner"];

type CardProps = { goal: Goal; round: Round; next: string; onNext: () => void; clip: "none" | "here" | "link"; real: boolean; onReal: (on: boolean) => void };

function ScorerCard({ goal, round, next, onNext, clip, real, onReal }: CardProps) {
  const won = points(round);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <section className={`reveal ${round.solved ? "" : "lost"}`}>
      <Tilt><article className={`card ${round.solved && !round.misses ? "foil" : ""}`}>
        <CardArt solved={round.solved} />
        <div>
          <p>{round.solved ? FINISH[round.misses] : "It got past you"}</p>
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
          {next}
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
