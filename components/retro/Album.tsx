"use client";

import { useState } from "react";
import { GoalStage } from "@/components/GoalStage";
import type { Badge } from "@/lib/game/badges";
import type { Goal } from "@/lib/goals/schema";
import { BadgeArt, CardArt } from "./art";
import { Tilt } from "./parts";
import type { Sticker } from "./storage";

type Props = { goals: Goal[]; stickers: Sticker[]; badges: Badge[]; night: boolean };

/** Every scorer the player has named, and the badges they have won. */
export function Album({ goals, stickers, badges, night }: Props) {
  const [watching, setWatching] = useState<Goal>();
  const got = new Map(stickers.map((s) => [s.id, s]));
  const count = goals.filter((g) => got.has(g.id)).length;
  // Solved goals first, so a new album doesn't open on a wall of gaps.
  const slots = goals.map((goal, i) => ({ goal, number: i + 1, sticker: got.get(goal.id) }));

  if (watching)
    return (
      <main className="page theatre">
        <button className="ghost" onClick={() => setWatching(undefined)}>
          Back to the album
        </button>
        <h1>{watching.scorer}</h1>
        <p className="lead">
          {watching.finalScore}. {watching.competition}, {watching.year}.
        </p>
        <GoalStage goal={watching} look={night ? "night" : "day"} names />
      </main>
    );

  return (
    <main className="page album">
      <h1>Sticker album</h1>
      <p className="lead">
        {count ? `You have ${count} of ${goals.length}. Tap one to watch it again from any angle.` : "Name a scorer and their sticker goes in here. Get it first try and it comes out in foil."}
      </p>
      <div className="collected" role="progressbar" aria-label="Stickers collected" aria-valuemin={0} aria-valuemax={goals.length} aria-valuenow={count}>
        <i style={{ width: `${(count / goals.length) * 100}%` }} />
      </div>
      <ul className="stickers">
        {[...slots.filter((s) => s.sticker), ...slots.filter((s) => !s.sticker)].map(({ goal, number, sticker }) => (
          <li key={goal.id}>
            {sticker ? (
              <Tilt>
                <button className={`sticker ${sticker.misses ? "" : "foil"}`} onClick={() => { setWatching(goal); window.scrollTo(0, 0); }}>
                  <CardArt solved variant={number} />
                  <strong>{goal.scorer}</strong>
                  <small>
                    {goal.year}, {sticker.misses ? `guess ${sticker.misses + 1}` : "first try"}
                  </small>
                </button>
              </Tilt>
            ) : (
              <div className="sticker gap">
                <b>{number}</b>
                <small>Not found yet</small>
              </div>
            )}
          </li>
        ))}
      </ul>
      <h2>Trophy cabinet</h2>
      <ul className="cabinet">
        {badges.map((b) => (
          <li key={b.id} className={b.won ? "won" : ""}>
            <BadgeArt won={b.won} id={b.id} />
            <strong>{b.name}</strong>
            <small>{b.how}</small>
          </li>
        ))}
      </ul>
    </main>
  );
}
