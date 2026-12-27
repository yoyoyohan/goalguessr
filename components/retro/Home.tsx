"use client";

import { useState } from "react";
import { GAME_NAME } from "@/config/game";
import { rankFor } from "@/lib/game/career";
import { readCode } from "@/lib/game/challenge";
import { THEME_MIN, THEMES } from "@/lib/game/quick";
import { MAX_GUESSES, type Round, total } from "@/lib/game/score";
import type { Goal } from "@/lib/goals/schema";
import { Cover } from "./art";
import { HomeScene } from "./HomeScene";
import { Icon } from "./icons";
import { Countdown, Dots, Flip } from "./parts";
import { type Day, localDate } from "./storage";
import type { QuickMode } from "./Quick";

export type Challenge = { goals: Goal[]; score: number };
export type Fixture = { number: number; date: string; done?: Day };

type Props = {
  goals: Goal[];
  all: Goal[];
  /** What the extra modes may use. */
  pool: Goal[];
  rounds: Round[];
  matchday: number;
  streak: number;
  points: number;
  best: Record<QuickMode, number>;
  fixtures: Fixture[];
  night: boolean;
  finished: boolean;
  onPlay: () => void;
  onTicket: () => void;
  /** Only in the preview. */
  onAgain?: () => void;
  onQuick: (mode: QuickMode) => void;
  onTheme: (goals: Goal[], name: string) => void;
  onFixture: (f: Fixture) => void;
  onChallenge: (c: Challenge) => void;
  onLocker: () => void;
  onHow: () => void;
};

const nice = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function Home(p: Props) {
  const [open, setOpen] = useState<"" | "training" | "fixtures" | "friend">("");
  const rank = rankFor(p.points);
  const started = p.rounds.length > 0;
  const flip = (which: typeof open) => () => setOpen(open === which ? "" : which);

  return (
    <main className="home">
      <section className="hero">
        <HomeScene night={p.night} />
        <div className="intro">
          <h1>{GAME_NAME}</h1>
          <p>Five famous goals, redrawn. Who scored them?</p>
          {p.finished ? (
            <>
              <button className="kick" onClick={p.onTicket}>
                See today&apos;s ticket
              </button>
              {p.onAgain && (
                <button className="ghost again" onClick={p.onAgain}>
                  Play again
                </button>
              )}
            </>
          ) : (
            <button className="kick" onClick={p.onPlay}>
              {started ? `Carry on with goal ${p.rounds.length + 1}` : "Kick off"}
            </button>
          )}
          <dl className="board">
            <div>
              <dt>Matchday</dt>
              <dd>
                <Flip value={String(p.matchday).padStart(3, "0")} />
              </dd>
            </div>
            <div>
              <dt>{p.finished ? "Score" : "Streak"}</dt>
              <dd>
                <Flip value={String(p.finished ? total(p.rounds) : p.streak).padStart(2, "0")} />
              </dd>
            </div>
            <div>
              <dt>Next game in</dt>
              <dd>
                <Countdown />
              </dd>
            </div>
          </dl>
          {started && !p.finished && <Dots rounds={p.rounds} count={p.goals.length} current={p.rounds.length} />}
        </div>
      </section>

      <div className="below">
        <button className="rank" onClick={p.onLocker}>
          <span>
            <small>Your rank</small>
            <strong>{rank.name}</strong>
          </span>
          <span className="climb">
            <i className="collected">
              <i style={{ width: `${Math.max(rank.progress * 100, 3)}%` }} />
            </i>
            <small>{rank.next ? `${rank.left} ${rank.left === 1 ? "point" : "points"} to ${rank.next.name}` : "You've reached the top"}</small>
          </span>
        </button>

        <h2>More ways to play</h2>
        <ul className="covers">
          <li className="wide">
            <button onClick={() => p.onQuick("stoppage")}>
              <Cover id="stoppage" />
              <strong>Stoppage time</strong>
              <small>Four names, one tap, 45 seconds.{p.best.stoppage > 0 && ` Best: ${p.best.stoppage}.`}</small>
            </button>
          </li>
          <li>
            <button onClick={() => p.onQuick("golden")}>
              <Cover id="golden" />
              <strong>Golden goal</strong>
              <small>One miss ends it.{p.best.golden > 0 && ` Best: ${p.best.golden}.`}</small>
            </button>
          </li>
          <li>
            <button aria-expanded={open === "training"} onClick={flip("training")}>
              <Cover id="training" />
              <strong>Training</strong>
              <small>Pick your kind of goal.</small>
            </button>
          </li>
          <li>
            <button aria-expanded={open === "fixtures"} onClick={flip("fixtures")}>
              <Cover id="fixtures" />
              <strong>Past matchdays</strong>
              <small>Catch up on days you missed.</small>
            </button>
          </li>
          <li>
            <button aria-expanded={open === "friend"} onClick={flip("friend")}>
              <Cover id="friend" />
              <strong>Beat a friend</strong>
              <small>Same five goals, best score wins.</small>
            </button>
          </li>
        </ul>

        {open === "training" && <Themes pool={p.pool} onTheme={p.onTheme} />}
        {open === "fixtures" && <Fixtures list={p.fixtures} onFixture={p.onFixture} />}
        {open === "friend" && <Friend goals={p.all} onChallenge={p.onChallenge} finished={p.finished} onTicket={p.onTicket} />}

        <button className="plain" onClick={p.onHow}>
          How to play
        </button>
      </div>
    </main>
  );
}

/** Brings a panel into view when it opens, since on a phone it is below the fold. */
const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

function Themes({ pool, onTheme }: { pool: Goal[]; onTheme: Props["onTheme"] }) {
  const themes = THEMES.map((t) => ({ ...t, goals: pool.filter(t.test) })).filter((t) => t.goals.length >= THEME_MIN);
  return (
    <section className="drawer" ref={show}>
      <h3>Pick a session</h3>
      <p>Up to five goals, full clues, no clock. Points count towards your rank.</p>
      <ul className="chips">
        {themes.map((t) => (
          <li key={t.id}>
            <button onClick={() => onTheme(t.goals, t.name)}>
              {t.name} <b>{t.goals.length}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Fixtures({ list, onFixture }: { list: Fixture[]; onFixture: Props["onFixture"] }) {
  return (
    <section className="drawer" ref={show}>
      <h3>Past matchdays</h3>
      <p>{list.length ? "These fill your album and rank. They don't change your streak." : "The first one appears here tomorrow."}</p>
      <ul className="fixtures">
        {list.map((f) => (
          <li key={f.date}>
            <button onClick={() => onFixture(f)} disabled={Boolean(f.done)}>
              <b>{f.number}</b>
              <span>{f.date === localDate(1) ? "Yesterday" : nice(f.date)}</span>
              {f.done ? <strong>{`${total(f.done.rounds)}/${f.done.rounds.length * MAX_GUESSES}`}</strong> : <strong className="go">Play</strong>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Friend({ goals, finished, onTicket, onChallenge }: { goals: Goal[]; finished: boolean; onTicket: () => void; onChallenge: Props["onChallenge"] }) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <section className="drawer" ref={show}>
      <h3>Beat a friend</h3>
      <p>
        {finished ? "Challenge someone from " : "Finish any five goals and the ticket gives you a code to send. "}
        {finished && (
          <button className="plain inline" onClick={onTicket}>
            today&apos;s ticket
          </button>
        )}
        {finished && "."} Been sent one? Paste it here.
      </p>
      {wrong && (
        <p className="sorry" role="alert">
          <Icon name="help" /> That code didn&apos;t work. Copy the whole message.
        </p>
      )}
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault();
          const found = readCode(text, goals);
          if (found) onChallenge(found);
          else setWrong(true);
        }}
      >
        <input id="code" aria-label="Challenge code" aria-invalid={wrong} placeholder="Challenge code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setWrong(false); }} />
        <button className="kick">Accept</button>
      </form>
    </section>
  );
}
