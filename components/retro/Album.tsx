"use client";

import type { Badge } from "@/lib/game/badges";
import type { Goal } from "@/lib/goals/schema";
import { BadgeArt, CardArt } from "./art";
import { Tilt } from "./parts";
import type { Sticker } from "./storage";

type Props = { goals: Goal[]; stickers: Sticker[]; badges: Badge[]; onWatch: (g: Goal) => void };

/** Every scorer the player has named, and the badges they have won. */
export function Album({ goals, stickers, badges, onWatch }: Props) {
  const got = new Map(stickers.map((s) => [s.id, s]));
  const count = goals.filter((g) => got.has(g.id)).length;
  const slots = goals.map((goal, i) => ({ goal, number: i + 1, sticker: got.get(goal.id) }));

  // Full-size stickers first and small numbers for the rest, so a new album is not a wall of gaps.
  const [found, gaps] = [slots.filter((s) => s.sticker), slots.filter((s) => !s.sticker)];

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
        {found.map(({ goal, number, sticker }) => (
          <li key={goal.id}>
            <Tilt>
              <button className={`sticker ${sticker!.misses ? "" : "foil"}`} onClick={() => onWatch(goal)}>
                <CardArt solved variant={number} />
                <strong>{goal.scorer}</strong>
                <small>
                  {goal.year}, {sticker!.misses ? `guess ${sticker!.misses + 1}` : "first try"}
                </small>
              </button>
            </Tilt>
          </li>
        ))}
      </ul>
      {gaps.length > 0 && <h2>Still to find</h2>}
      <ul className="gaps">
        {gaps.map(({ number }) => (
          <li key={number}>{number}</li>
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
