"use client";

import type { ReactNode } from "react";
import { BALLS, type Career, RANKS, rankFor, TRAILS } from "@/lib/game/career";
import { Icon } from "./icons";
import { BigBall } from "./Spinner";

type Props = { career: Career; points: number; onPick: (change: Partial<Career>) => void; children?: ReactNode };

/** The player's rank, and the balls and shot lines it has unlocked. They show up in every goal. */
export function Locker({ career, points, onPick, children }: Props) {
  const rank = rankFor(points);
  const ball = BALLS.find((b) => b.id === career.ball && b.rank <= rank.index) ?? BALLS[0];
  const trail = TRAILS.find((t) => t.id === career.trail && t.rank <= rank.index) ?? TRAILS[0];
  return (
    <main className="page locker">
      <h1>Your locker</h1>
      <div className="twocol">
        <section className="peg">
          <BigBall ball={ball} />
          <svg className="line" viewBox="0 0 300 40" aria-hidden="true">
            <path d="M6 34Q140 -14 294 20" fill="none" stroke={trail.colour} strokeWidth="9" strokeLinecap="round" />
          </svg>
          <p>You&apos;ll see these in every goal you play.</p>
        </section>
        <section>
          <h2>Ball</h2>
          <ul className="picks">
            {BALLS.map((b) => {
              const locked = b.rank > rank.index;
              return (
                <li key={b.id}>
                  <button disabled={locked} aria-pressed={b.id === ball.id} onClick={() => onPick({ ball: b.id })}>
                    <span className="swatch" style={{ background: `radial-gradient(circle at 50% 50%, ${b.patch} 0 26%, transparent 27%), radial-gradient(circle at 8% 22%, ${b.patch} 0 17%, transparent 18%), radial-gradient(circle at 92% 22%, ${b.patch} 0 17%, transparent 18%), radial-gradient(circle at 24% 94%, ${b.patch} 0 17%, transparent 18%), radial-gradient(circle at 76% 94%, ${b.patch} 0 17%, transparent 18%), ${b.base}` }} />
                    <span>
                      {b.name}
                      {locked && (
                        <small>
                          <Icon name="lock" /> {RANKS[b.rank].name}
                        </small>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <h2>Shot line</h2>
          <ul className="picks">
            {TRAILS.map((t) => {
              const locked = t.rank > rank.index;
              return (
                <li key={t.id}>
                  <button disabled={locked} aria-pressed={t.id === trail.id} onClick={() => onPick({ trail: t.id })}>
                    <span className="swatch thin" style={{ background: t.colour }} />
                    <span>
                      {t.name}
                      {locked && (
                        <small>
                          <Icon name="lock" /> {RANKS[t.rank].name}
                        </small>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <section>
        <h2>The way up</h2>
        <p className="lead">
          You have {points} career {points === 1 ? "point" : "points"}. Every goal you name, in any mode, adds more.
        </p>
        <ol className="rungs">
          {RANKS.map((r, i) => (
            <li key={r.name} className={i < rank.index ? "past" : i === rank.index ? "now" : ""} aria-current={i === rank.index ? "step" : undefined}>
              <b>{r.from}</b>
              {r.name}
            </li>
          ))}
        </ol>
      </section>
      {children}
    </main>
  );
}
