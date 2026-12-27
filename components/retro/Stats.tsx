"use client";

import { MAX_GUESSES, type Round, total } from "@/lib/game/score";
import { Flip } from "./parts";
import { type Day, localDate, streak } from "./storage";

const WEEKS = 5;

export function Stats({ days, best, onPlay }: { days: Day[]; best: { stoppage: number; golden: number }; onPlay: () => void }) {
  const all = days.flatMap((d) => d.rounds);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const rows: { label: string; kind: string; test: (r: Round) => boolean }[] = [
    ...["First try", "2nd guess", "3rd guess", "4th guess", "5th guess"].map((label, misses) => ({ label, kind: misses ? "helped" : "first", test: (r: Round) => r.solved && r.misses === misses })),
    { label: "Missed", kind: "missed", test: (r) => !r.solved },
  ];
  const counts = rows.map((r) => ({ ...r, n: all.filter(r.test).length }));
  const most = Math.max(...counts.map((r) => r.n), 1);
  // Whole weeks, Monday first, ending with this one.
  const today = (new Date().getDay() + 6) % 7;
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => {
    const back = WEEKS * 7 - 7 + today - i;
    return { back, date: localDate(back), day: byDate.get(localDate(back)) };
  });
  return (
    <main className="page">
      <h1>My stats</h1>
      {days.length === 0 && (
        <p className="lead">
          Nothing here yet. Finish today&apos;s five and your numbers go up on the board.{" "}
          <button className="plain inline" onClick={onPlay}>
            Play now
          </button>
        </p>
      )}
      <dl className="board four">
        {[
          ["Played", days.length],
          ["Streak", streak(days)],
          ["Best day", Math.max(0, ...days.map((d) => total(d.rounds)))],
          ["Average", days.length ? Math.round(total(all) / days.length) : 0],
          ["Stoppage time best", best.stoppage],
          ["Golden goal best", best.golden],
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
          {counts.map((r) => (
            <div className="bar" key={r.label}>
              <span>{r.label}</span>
              <i>
                <b className={r.kind} style={{ width: `${(r.n / most) * 100}%` }} />
              </i>
              <strong>{r.n}</strong>
            </div>
          ))}
        </section>
        <section>
          <h2>Last five weeks</h2>
          <ol className="calendar">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <li key={i} className="head" aria-hidden="true">
                {d}
              </li>
            ))}
            {cells.map(({ back, date, day }) => {
              const sum = day ? total(day.rounds) : 0;
              const part = day ? sum / (day.rounds.length * MAX_GUESSES) : 0;
              return (
                <li key={date} className={back < 0 ? "ahead" : !day ? "" : part >= 0.72 ? "high" : part >= 0.4 ? "mid" : "low"} aria-label={back < 0 ? undefined : `${date}: ${day ? `${sum} points` : "not played"}`} aria-hidden={back < 0}>
                  {day ? sum : ""}
                </li>
              );
            })}
          </ol>
          <p className="legend">The number is that day&apos;s score out of 25.</p>
        </section>
      </div>
    </main>
  );
}
