"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoalStage } from "@/components/GoalStage";
import { compileGoal } from "@/lib/engine/compile";
import type { Kit } from "@/lib/game/career";
import { FIVE, TOP_VALUE, valueAt, zoneOf, zonePoints, ZONES } from "@/lib/game/five";
import { options } from "@/lib/game/quick";
import { shuffled } from "@/lib/game/random";
import { sound } from "@/lib/game/sound";
import type { Goal } from "@/lib/goals/schema";
import { Icon } from "./icons";
import { Flip } from "./parts";

export type FiveMode = "eye" | "next";
type Props = {
  mode: FiveMode;
  pool: Goal[];
  goals: Goal[];
  best: number;
  night: boolean;
  quiet: boolean;
  kit: Kit;
  onEnd: (score: number) => void;
  onLeave: () => void;
  onMute: () => void;
};

const NAME = { eye: "Quick eye", next: "What happens next?" };
const MAX = { eye: FIVE * TOP_VALUE, next: FIVE * 3 };

/** Five goals for a score. Either name the scorer early, or say where the shot goes. */
export function Five(props: Props) {
  const [go, setGo] = useState(0);
  return <Run key={go} {...props} onAgain={() => setGo(go + 1)} />;
}

function Run({ mode, pool, goals, best, night, quiet, kit, onEnd, onLeave, onMute, onAgain }: Props & { onAgain: () => void }) {
  const [deck] = useState(() => shuffled(pool).slice(0, FIVE));
  const [record] = useState(best);
  const [at, setAt] = useState(0);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const goal = deck[at];

  const won = (points: number) => {
    if (points) sound.right();
    else sound.miss();
    setScore(score + points);
  };
  const next = () => {
    if (at + 1 < deck.length) return setAt(at + 1);
    sound.whistle();
    onEnd(score);
    setOver(true);
    window.scrollTo(0, 0);
  };

  if (over)
    return (
      <div className={`retro inside ${night ? "night" : ""}`}>
        <main className="page fulltime">
          <h1>Full time</h1>
          <p className="lead">{NAME[mode]}</p>
          <p className="total">
            {score}
            <small>/{MAX[mode]}</small>
          </p>
          <p className="lead">{score > record ? "That's your best yet." : record ? `Your best is ${record}.` : "Everyone starts somewhere."}</p>
          <div className="actions">
            <button className="kick" onClick={onAgain}>
              Go again
            </button>
            <button className="ghost" onClick={onLeave}>
              Back to the start
            </button>
          </div>
        </main>
      </div>
    );

  const Turn = mode === "eye" ? Early : Freeze;
  return (
    <div className={`retro match quick inside ${night ? "night" : ""}`}>
      <header className="scorebar">
        <button className="logo" onClick={onLeave} aria-label="Leave this game">
          <Icon name="back" />
          <span>{NAME[mode]}</span>
        </button>
        <strong className="room">
          {at + 1} of {deck.length}
        </strong>
        <span className="score">
          <small>Points</small>
          <Flip value={String(score).padStart(2, "0")} label={`${score} points`} />
          <button className="mute" aria-pressed={!quiet} aria-label="Sound" onClick={onMute}>
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      <main className="field">
        <Turn key={goal.id} goal={goal} goals={goals} first={at === 0} last={at + 1 === deck.length} look={night ? "night" : "day"} kit={kit} onWon={won} onNext={next} />
      </main>
    </div>
  );
}

type TurnProps = { goal: Goal; goals: Goal[]; first: boolean; last: boolean; look: "day" | "night"; kit: Kit; onWon: (points: number) => void; onNext: () => void };
const strikeSound = () => sound.kick();
const goalTime = (g: Goal) => g.ball[g.ball.length - 1].to;

/** The goal plays once in slow motion, and a right name is worth less the longer you wait. */
function Early({ goal, goals, first, last, look, kit, onWon, onNext }: TurnProps) {
  const from = Math.max(goal.strikeTime - 4, 0);
  const names = useMemo(() => options(goal, goals), [goal, goals]);
  const [worth, setWorth] = useState(TOP_VALUE);
  const [picked, setPicked] = useState<string>();
  const time = useCallback((t: number) => setWorth(valueAt(t, from, goalTime(goal))), [from, goal]);
  const pick = useCallback(
    (name: string) => {
      if (picked) return;
      setPicked(name);
      onWon(name === goal.scorer ? worth : 0);
    },
    [picked, goal, worth, onWon],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const name = names[Number(e.key) - 1];
      if (name) pick(name);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [names, pick]);
  const right = picked === goal.scorer;

  return (
    <>
      <GoalStage goal={goal} bare pace={0.5} look={look} kit={kit} onStrike={strikeSound} onTime={picked ? undefined : time} from={from} until={goalTime(goal) + 0.9} />
      <div className="desk">
        <h2>{picked ? (right ? `+${worth}` : "Not this time") : "Who's about to score?"}</h2>
        {picked ? (
          <p className="about">
            {goal.scorer}. {goal.finalScore}, {goal.year}.
          </p>
        ) : (
          <div className="worth">
            <span>
              <i style={{ width: `${worth * 10}%` }} />
            </span>
            <b>{worth}</b>
            <small>{worth === 1 ? "point" : "points"}</small>
          </div>
        )}
        {first && !picked && <p className="about">One try. The sooner you name them, the more it&apos;s worth.</p>}
        <div className="options">
          {names.map((name, i) => (
            <button key={name} disabled={Boolean(picked)} className={!picked ? "" : name === goal.scorer ? "right" : name === picked ? "wrong" : "dim"} onClick={() => pick(name)}>
              <kbd aria-hidden="true">{i + 1}</kbd>
              {name}
            </button>
          ))}
        </div>
        {picked && <Next last={last} onNext={onNext} />}
      </div>
    </>
  );
}

/** The picture stops just before the shot, and you say which part of the goal it goes in. */
function Freeze({ goal, first, last, look, kit, onWon, onNext }: TurnProps) {
  const [picked, setPicked] = useState<number>();
  const [frozen, setFrozen] = useState(false);
  const stop = Math.max(goal.strikeTime - 0.04, 0.1);
  const from = Math.max(goal.strikeTime - 4, 0);
  const answer = useMemo(() => {
    const c = compileGoal(goal);
    return zoneOf(c.ball(c.goalTime));
  }, [goal]);
  const time = useCallback((t: number) => t >= stop && setFrozen(true), [stop]);
  const open = picked !== undefined;
  const points = open ? zonePoints(picked, answer) : 0;
  return (
    <>
      <GoalStage goal={goal} bare={!open} simple look={look} kit={kit} onStrike={strikeSound} onTime={time} from={open ? Math.max(goal.strikeTime - 1.2, 0) : from} until={open ? goalTime(goal) + 0.9 : stop} />
      <div className="desk">
        <h2>{open ? (points === 3 ? "Spot on, +3" : points ? "Right side, +1" : "Fooled you") : "Where does it go?"}</h2>
        <p className="about" role="status">
          {open ? `${goal.scorer} went ${ZONES[answer].toLowerCase()}. ${goal.finalScore}, ${goal.year}.` : first ? "Three points for the exact spot, one for the right side." : frozen ? "The shot's coming. Pick a spot." : "Watch closely."}
        </p>
        <div className="zones">
          {ZONES.map((z, i) => (
            <button
              key={z}
              aria-label={z}
              disabled={open}
              className={!open ? "" : i === answer ? "right" : i === picked ? "wrong" : ""}
              onClick={() => {
                setPicked(i);
                onWon(zonePoints(i, answer));
              }}
            />
          ))}
        </div>
        {open && <Next last={last} onNext={onNext} />}
      </div>
    </>
  );
}

function Next({ last, onNext }: { last: boolean; onNext: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <button className="kick" ref={button} onClick={onNext}>
      {last ? "See your score" : "Next goal"}
    </button>
  );
}
