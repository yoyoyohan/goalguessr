export const MAX_GUESSES = 5;

/** How one goal went. `misses` counts wrong guesses and skips. */
export type Round = { solved: boolean; misses: number };

/** 5 for a first try, then one less for every miss. Nothing for a goal that was not solved. */
export const points = (r: Round) => (r.solved ? MAX_GUESSES - r.misses : 0);
export const total = (rounds: Round[]) => rounds.reduce((sum, r) => sum + points(r), 0);

export function shareText(name: string, day: number, rounds: Round[], link: string): string {
  const squares = rounds.map((r) => (!r.solved ? "🟥" : r.misses ? "🟨" : "🟩")).join(" ");
  return `${name} #${day}  ${total(rounds)}/${rounds.length * MAX_GUESSES}\n${squares}\n${link}`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(" ");
