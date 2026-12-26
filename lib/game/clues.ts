import type { Goal } from "../goals/schema";
import { initials } from "./score";

/** `value` is the text on the card. The celebration card plays a replay instead. */
export type Clue = { name: string; the: string; value: string; replay?: boolean };

/** One clue for each miss before the last, vaguest first. */
export function cluesFor(goal: Goal): Clue[] {
  const teams = { name: "Teams", the: "the teams", value: `${goal.attackingTeam} v ${goal.defendingTeam}` };
  const letters = { name: "Initials", the: "the initials", value: initials(goal.scorer) };
  if (!goal.celebration)
    return [{ name: "Competition", the: "the competition", value: goal.competition }, { name: "Year", the: "the year", value: String(goal.year) }, teams, letters];
  return [
    { name: "Celebration", the: "how the scorer celebrated", value: "Watch it", replay: true },
    { name: "Competition", the: "the competition and year", value: `${goal.competition} ${goal.year}` },
    teams,
    letters,
  ];
}
