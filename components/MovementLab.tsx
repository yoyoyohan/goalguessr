"use client";

import { useMemo, useState } from "react";
import { GAME_NAME } from "@/config/game";
import { checkGoal } from "@/lib/engine/checks";
import type { Goal } from "@/lib/goals/schema";
import { GoalStage } from "./GoalStage";

/** Phase 1 test page. It shows answers, so it is never part of the live game. */
export function MovementLab({ goals, tabs }: { goals: Goal[]; tabs?: string[] }) {
  const [index, setIndex] = useState(0);
  const [names, setNames] = useState(false);
  const goal = goals[index];
  const problems = useMemo(() => checkGoal(goal), [goal]);

  return (
    <main>
      <header>
        <h1>{GAME_NAME}</h1>
        <p>Movement test</p>
      </header>

      <nav aria-label="Goals">
        {goals.map((g, i) => (
          <button key={i} aria-pressed={i === index} onClick={() => setIndex(i)}>
            {tabs?.[i] ?? `${g.scorer.split(" ").slice(-1)[0]} ${g.year}`}
          </button>
        ))}
      </nav>

      <div className="layout">
        <GoalStage goal={goal} names={names} />

        <section className="notes">
          <label className="toggle">
            <input id="names" type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} />
            Show names on key players
          </label>

          <h2>{goal.scorer}</h2>
          <p>
            {goal.finalScore}
            <br />
            {goal.year} {goal.competition}, {goal.stage.toLowerCase()}
          </p>
          <p className={problems.length ? "check bad" : "check"}>
            {problems.length ? `${problems.length} movement problems` : "Passes all movement checks"}. Status: {goal.status}.
          </p>
          {problems.length > 0 && (
            <ul>
              {problems.map((p, i) => (
                <li key={i}>
                  {p.t.toFixed(2)}s, {p.player}: {p.message}
                </li>
              ))}
            </ul>
          )}

          {goal.review && (
            <>
              <h2>Check these against footage</h2>
              <ul>
                {goal.review.unsure.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
