"use client";

import { GAME_NAME } from "@/config/game";
import { rankFor } from "@/lib/game/career";
import { makeCode } from "@/lib/game/challenge";
import { GOALS_A_DAY } from "@/lib/game/schedule";
import { MAX_GUESSES, points, type Round, shareText, total } from "@/lib/game/score";
import type { Goal } from "@/lib/goals/schema";
import { Countdown, Dots, outcome, ShareButton, site } from "./parts";
import { Trophy } from "./Spinner";

export type Ended = {
  kind: "daily" | "late" | /** A set that can only be played once. */ "theme" | "challenge" | /** Today's five once more, for testing. It counts for nothing. */ "again" | /** Five goals played to dare a friend. */ "duel";
  title: string;
  /** Matchday number, when it was a day's game. */
  number?: number;
  goals: Goal[];
  rounds: Round[];
  /** A friend's score. */
  target?: number;
  /** Which theme it was. */
  theme?: string;
};

type Props = Ended & { streak: number; career: number; onWatch: (g: Goal) => void; onHome: () => void; onAgain: () => void };

export function Results({ kind, title, number, goals, rounds, target, streak, career, onWatch, onHome, onAgain }: Props) {
  const sum = total(rounds);
  const max = rounds.length * MAX_GUESSES;
  const share = sum / max;
  const verdict =
    target !== undefined
      ? sum > target
        ? "You won"
        : sum === target
          ? "Honours even"
          : "They got you"
      : share === 1
        ? "A perfect day"
        : share >= 0.72
          ? "Top of the table"
          : share >= 0.4
            ? "Solid away point"
            : "Rebuilding season";
  const rank = rankFor(career);
  const url = site();
  // A theme's goals stay in the theme, so it can't be sent on as a duel.
  const code = kind !== "theme" && goals.length === GOALS_A_DAY ? makeCode(goals.map((g) => g.id), sum) : undefined;
  const dare = code && `I got ${sum}/${max} on these five goals in ${GAME_NAME}. Beat that.\n${url ? `${url}/?c=${code}` : `Challenge code: ${code}`}`;
  return (
    <main className="page results">
      <Trophy metal={share >= 0.72 ? "gold" : share >= 0.4 ? "silver" : "bronze"} />
      <article className="ticket">
        <div className="stub">
          <h1>{verdict}</h1>
          <p className="total" aria-label={`${sum} out of ${max} points`}>
            {sum}
            <small>/{max}</small>
          </p>
          <Dots rounds={rounds} count={rounds.length} />
          {target !== undefined && <p>Your friend scored {target}.</p>}
          {kind === "duel" && <p>Now send it. Your friend gets the same five goals.</p>}
        </div>
        <div className="tear">
          <span>{GAME_NAME}</span>
          <strong>{title}</strong>
          <span>{kind === "daily" ? `Streak ${streak} ${streak === 1 ? "day" : "days"}` : rank.name}</span>
          <i className="bars" aria-hidden="true" />
        </div>
      </article>
      <div className="actions">
        {number !== undefined && <ShareButton label="Share result" text={shareText(GAME_NAME, number, rounds, url).trim()} />}
        {dare && <ShareButton label={kind === "duel" ? "Send the duel" : "Duel a friend"} text={dare} className={number === undefined ? "kick" : "ghost"} />}
        {kind === "theme" && <ShareButton label="Share result" text={`I got ${sum}/${max} on the ${title} theme in ${GAME_NAME}. You only get one go.${url ? `\n${url}` : ""}`} className="kick" />}
        <button className="ghost" onClick={kind === "again" ? onAgain : onHome}>
          {kind === "again" ? "Play again" : "More ways to play"}
        </button>
        {kind === "again" && (
          <button className="ghost" onClick={onHome}>
            Back to the start
          </button>
        )}
      </div>
      <section className="recap">
        <h2>The goals</h2>
        <ol>
          {goals.map((g, i) => (
            <li key={g.id}>
              <button onClick={() => onWatch(g)}>
                <b className={outcome(rounds[i])}>{points(rounds[i])}</b>
                <span>
                  <strong>{g.scorer}</strong>
                  <small>
                    {g.attackingTeam} v {g.defendingTeam}, {g.year}
                  </small>
                </span>
                <em>Watch</em>
              </button>
            </li>
          ))}
        </ol>
      </section>
      {kind === "daily" && (
        <div className="board wide">
          <div>
            <span>Next game in</span>
            <Countdown />
          </div>
        </div>
      )}
    </main>
  );
}
