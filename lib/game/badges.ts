import { MAX_GUESSES, type Round, total } from "./score";

export type Badge = { id: string; name: string; how: string; won: boolean };
type Played = { rounds: Round[] };

/** Worked out from the saved days every time, so nothing extra has to be stored. */
export function badges(days: Played[], stickers: number, streak: number, best: { stoppage: number; golden: number } = { stoppage: 0, golden: 0 }): Badge[] {
  const all = days.flatMap((d) => d.rounds);
  const firsts = all.filter((r) => r.solved && !r.misses).length;
  return [
    { id: "debut", name: "Debut", how: "Finish your first game", won: days.length > 0 },
    { id: "eye", name: "Eagle eye", how: "Name a scorer first try", won: firsts > 0 },
    { id: "late", name: "Last minute winner", how: "Get one on your fifth guess", won: all.some((r) => r.solved && r.misses === MAX_GUESSES - 1) },
    { id: "clean", name: "Clean sheet", how: "Miss none of the day's goals", won: days.some((d) => d.rounds.length > 0 && d.rounds.every((r) => r.solved)) },
    { id: "hat", name: "Hat-trick", how: "Three first tries in one day", won: days.some((d) => d.rounds.filter((r) => r.solved && !r.misses).length >= 3) },
    { id: "form", name: "In form", how: "Play three days in a row", won: streak >= 3 },
    { id: "ten", name: "Collector", how: "Put ten stickers in the album", won: stickers >= 10 },
    { id: "perfect", name: "Perfect day", how: "Score full marks", won: days.some((d) => d.rounds.length > 0 && total(d.rounds) === d.rounds.length * MAX_GUESSES) },
    { id: "clock", name: "Time added on", how: "Name eight in Stoppage time", won: best.stoppage >= 8 },
    { id: "nerve", name: "Nerves of steel", how: "Seven in a row in Golden goal", won: best.golden >= 7 },
  ];
}
