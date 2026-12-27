"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoalStage } from "@/components/GoalStage";
import type { Kit } from "@/lib/game/career";
import { CLOCK, options } from "@/lib/game/quick";
import { shuffled } from "@/lib/game/random";
import { sound } from "@/lib/game/sound";
import type { Goal } from "@/lib/goals/schema";
import { Icon } from "./icons";
import { Flip } from "./parts";

export type QuickMode = "stoppage" | "golden";
type Props = {
  mode: QuickMode;
  /** The goals that may come up. */
  pool: Goal[];
  /** Every goal, for the wrong names. */
  goals: Goal[];
  best: number;
  night: boolean;
  quiet: boolean;
  kit: Kit;
  onEnd: (score: number) => void;
  onLeave: () => void;
  onMute: () => void;
};

export const QUICK = {
  stoppage: { name: "Stoppage time", rule: `${CLOCK.start} seconds on the clock. A right name adds ${CLOCK.right}, a wrong one takes ${-CLOCK.wrong}.` },
  golden: { name: "Golden goal", rule: "Keep naming scorers. One wrong name and it's over." },
};

/** Four names, one tap. Either against the clock or until the first mistake. */
export function Quick(props: Props) {
  const [go, setGo] = useState(0);
  return <Run key={go} {...props} onAgain={() => setGo(go + 1)} />;
}

function Run({ mode, pool, goals, best, night, quiet, kit, onEnd, onLeave, onMute, onAgain }: Props & { onAgain: () => void }) {
  const [deck] = useState(() => shuffled(pool));
  const [record] = useState(best);
  const [at, setAt] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string>();
  const [over, setOver] = useState(false);
  const [left, setLeft] = useState(CLOCK.start);
  const [change, setChange] = useState(0);
  const goal = deck[at];
  const names = useMemo(() => options(goal, goals), [goal, goals]);
  const timed = mode === "stoppage";
  const strike = useCallback(() => sound.kick(), []);

  const finish = useRef(onEnd);
  useEffect(() => {
    finish.current = onEnd;
  });
  useEffect(() => {
    if (!over) return;
    sound.whistle();
    finish.current(score);
    window.scrollTo(0, 0);
    // Only once, when the run ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  // The clock stops while an answer is being shown, so nobody loses time to loading.
  useEffect(() => {
    if (!timed || over || picked) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const gone = Math.min((now - last) / 1000, 0.5);
      last = now;
      setLeft((v) => Math.max(v - gone, 0));
    }, 100);
    return () => clearInterval(id);
  }, [timed, over, picked, at]);
  const second = Math.ceil(left);
  useEffect(() => {
    if (!timed || over) return;
    if (left <= 0) setOver(true);
    else if (second <= 5) sound.tick();
  }, [timed, over, left <= 0, second]);

  const pick = useCallback(
    (name: string) => {
      if (picked || over) return;
      const right = name === goal.scorer;
      setPicked(name);
      if (right) sound.right();
      else sound.miss();
      const next = score + (right ? 1 : 0);
      const time = left + (right ? CLOCK.right : CLOCK.wrong);
      setScore(next);
      if (timed) {
        setChange(right ? CLOCK.right : CLOCK.wrong);
        setLeft(Math.max(time, 0));
      }
      setTimeout(
        () => {
          if ((!timed && !right) || (timed && time <= 0) || at + 1 === deck.length) return setOver(true);
          setPicked(undefined);
          setAt(at + 1);
        },
        right ? 750 : 1500,
      );
    },
    [picked, over, goal, score, left, timed, at, deck],
  );

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const name = names[Number(e.key) - 1];
      if (name) pick(name);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [names, pick]);

  if (over) {
    const all = score === deck.length;
    return (
      <div className={`retro inside ${night ? "night" : ""}`}>
        <main className="page fulltime">
          <h1>{all ? "You named them all" : "Full time"}</h1>
          <p className="lead">{QUICK[mode].name}</p>
          <p className="total">{score}</p>
          <p className="lead">
            {score > record ? "That's your best yet." : record ? `Your best is ${record}.` : "Everyone starts somewhere."}
            {!all && picked && picked !== goal.scorer && ` The last one was ${goal.scorer}.`}
          </p>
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
  }

  return (
    <div className={`retro match quick inside ${night ? "night" : ""}`}>
      <header className="scorebar">
        <button className="logo" onClick={onLeave} aria-label="Leave this game">
          <Icon name="back" />
          <span>{QUICK[mode].name}</span>
        </button>
        {timed && (
          <span className={`clock ${left < 10 ? "low" : ""}`} role="timer" aria-label={`${second} seconds left`}>
            <Flip value={String(second).padStart(2, "0")} label={`${second} seconds`} />
            {picked && (
              <b className={change > 0 ? "plus" : "minus"} key={at}>
                {change > 0 ? `+${change}` : change}
              </b>
            )}
          </span>
        )}
        <span className="score">
          <small>Goals</small>
          <Flip value={String(score).padStart(2, "0")} label={`${score} named`} />
          <button className="mute" aria-pressed={!quiet} aria-label="Sound" onClick={onMute}>
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      <main className="field">
        <GoalStage goal={goal} simple look={night ? "night" : "day"} kit={kit} onStrike={strike} from={Math.max(goal.strikeTime - 4, 0)} until={goal.ball[goal.ball.length - 1].to + 0.9} />
        <div className="desk">
          <h2>Who scored it?</h2>
          <p className="about">{at === 0 ? QUICK[mode].rule : timed ? "Keep going." : `${score} in a row. Your best is ${Math.max(record, score)}.`}</p>
          <div className="options" key={at}>
            {names.map((name, i) => (
              <button key={name} disabled={Boolean(picked)} className={!picked ? "" : name === goal.scorer ? "right" : name === picked ? "wrong" : "dim"} onClick={() => pick(name)}>
                <kbd aria-hidden="true">{i + 1}</kbd>
                {name}
              </button>
            ))}
          </div>
          <p className="sr" role="status">
            {picked && (picked === goal.scorer ? "Right" : `Wrong. It was ${goal.scorer}`)}
          </p>
        </div>
      </main>
    </div>
  );
}
