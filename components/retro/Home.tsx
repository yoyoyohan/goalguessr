"use client";

import { useState } from "react";
import { GAME_NAME, PAST_MATCHDAYS_OPEN } from "@/config/game";
import { readRoomCode } from "@/lib/draw/rules";
import { type Kit, rankFor } from "@/lib/game/career";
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
  kit: Kit;
  finished: boolean;
  onPlay: () => void;
  onTicket: () => void;
  /** Only in the preview. */
  onAgain?: () => void;
  onDuel: () => void;
  /** With a code when a friend has sent one. */
  onDraw: (code?: string) => void;
  onQuick: (mode: QuickMode) => void;
  onTheme: (goals: Goal[], name: string) => void;
  onFixture: (f: Fixture) => void;
  onChallenge: (c: Challenge) => void;
  onLocker: () => void;
  onHow: () => void;
};

const nice = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function Home(p: Props) {
  const [open, setOpen] = useState<"" | "training" | "fixtures">("");
  const rank = rankFor(p.points);
  const started = p.rounds.length > 0;
  const flip = (which: typeof open) => () => setOpen(open === which ? "" : which);

  return (
    <main className="home">
      <section className="hero">
        <HomeScene night={p.night} kit={p.kit} />
        <div className="intro">
          <h1>{GAME_NAME}</h1>
          <p>Five famous goals, redrawn. Who scored them?</p>
          <div className="start">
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
            <p className="friendly">
              <button onClick={p.onDuel}>Duel a friend</button>
              <button onClick={() => p.onDraw()}>Draw the goal</button>
            </p>
          </div>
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
        <h2>Play with friends</h2>
        <div className="versus">
          <article className="mode duel">
            <Cover id="friend" />
            <div>
              <h3>Duel</h3>
              <p>Play five goals, then send them to a friend. Same goals, best score wins.</p>
              <div className="go">
                <button className="kick" onClick={p.onDuel}>
                  Start a duel
                </button>
              </div>
            </div>
          </article>
          <article className="mode draw">
            <Cover id="draw" />
            <div>
              <h3>
                Draw the goal <em>New</em>
              </h3>
              <p>One of you draws a famous goal live. Everyone else races to name the scorer.</p>
              <div className="go">
                <button className="kick" onClick={() => p.onDraw()}>
                  Open the drawing room
                </button>
              </div>
            </div>
          </article>
        </div>

        <Code goals={p.all} onChallenge={p.onChallenge} onDraw={p.onDraw} />

        <h2>Play on your own</h2>
        <div className="solo">
          <Mode id="stoppage" name="Stoppage time" about="Four names, one tap, 45 seconds." best={p.best.stoppage} onGo={() => p.onQuick("stoppage")} />
          <Mode id="golden" name="Golden goal" about="Keep going until your first miss." best={p.best.golden} onGo={() => p.onQuick("golden")} />
          <Mode id="training" name="Training" about="Pick your kind of goal. No clock." action="Pick a session" open={open === "training"} onGo={flip("training")} />
          <Mode id="fixtures" name="Past matchdays" about="Catch up on days you missed." action="Pick a day" locked={!PAST_MATCHDAYS_OPEN} open={open === "fixtures"} onGo={flip("fixtures")} />
        </div>
        {open === "training" && <Themes pool={p.pool} onTheme={p.onTheme} />}
        {open === "fixtures" && <Fixtures list={p.fixtures} onFixture={p.onFixture} />}

        <article className="mode dressing">
          <span className="outfit" aria-hidden="true">
            {[p.kit.outfit.shirt, p.kit.outfit.second, p.kit.outfit.shorts, p.kit.outfit.socks, p.kit.boots].map((c, i) => (
              <i key={i} style={{ background: c }} />
            ))}
          </span>
          <div>
            <h3>
              Dress your player <em>New</em>
            </h3>
            <p>Design a kit, pick boots and choose from nine 3D balls. That&apos;s your player taking the penalty up there.</p>
            <button className="kick" onClick={p.onLocker}>
              Open your locker
            </button>
          </div>
        </article>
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

        <button className="plain" onClick={p.onHow}>
          How to play
        </button>
        <p className="small">Not affiliated with or endorsed by any player, club, league or FIFA.</p>
      </div>
    </main>
  );
}

type ModeProps = { id: "stoppage" | "golden" | "training" | "fixtures"; name: string; about: string; best?: number; action?: string; open?: boolean; locked?: boolean; onGo: () => void };

function Mode({ id, name, about, best = 0, action = "Play", open, locked = false, onGo }: ModeProps) {
  return (
    <article className="mode">
      <Cover id={id} />
      <div>
        <h3>{name}</h3>
        <p>
          {about} {best > 0 && <b>Best: {best}.</b>}
        </p>
        <button className="kick" aria-label={action === "Play" ? `Play ${name}` : undefined} aria-expanded={open} disabled={locked} onClick={onGo}>
          {locked ? "Members only" : action}
        </button>
      </div>
    </article>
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

/** One box for everything a friend can send: a duel or a drawing room. */
function Code({ goals, onChallenge, onDraw }: { goals: Goal[]; onChallenge: Props["onChallenge"]; onDraw: Props["onDraw"] }) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="paste"
      onSubmit={(e) => {
        e.preventDefault();
        const duel = readCode(text, goals);
        const room = readRoomCode(text);
        if (duel) onChallenge(duel);
        else if (room) onDraw(room);
        else setWrong(true);
      }}
    >
      <label htmlFor="code">
        Got a code? <small>From a duel or a drawing room</small>
      </label>
      <input id="code" aria-invalid={wrong} placeholder="Paste it here" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setWrong(false); }} />
      <button className="kick">Join</button>
      {wrong && (
        <p className="sorry" role="alert">
          <Icon name="help" /> That code didn&apos;t work. Copy the whole message.
        </p>
      )}
    </form>
  );
}
