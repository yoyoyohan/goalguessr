import { hash } from "./random";
import { GOALS_A_DAY } from "./schedule";

/** No 0, 1, I or O, which are easy to mix up when typed by hand. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const EACH = 4;
const LENGTH = GOALS_A_DAY * EACH + 2;

const letters = (n: number, size: number) => Array.from({ length: size }, (_, i) => LETTERS[(n >>> (5 * i)) & 31]).join("");
/** Says which goal it is without giving away the name. */
export const goalCode = (id: string) => letters(hash(id), EACH);
const check = (body: string) => LETTERS[hash(body) & 31];

/** Five goals and a score to beat, packed into something short enough to paste into a chat. */
export function makeCode(ids: string[], score: number): string {
  const body = ids.map(goalCode).join("") + LETTERS[score];
  return body + check(body);
}

/** Reads a code out of a link or a whole message. Nothing if it is mistyped or a goal is missing here. */
export function readCode<T extends { id: string }>(text: string, goals: T[]): { goals: T[]; score: number } | undefined {
  const found = text.toUpperCase().match(new RegExp(`(?<![A-Z0-9])[${LETTERS}]{${LENGTH}}(?![A-Z0-9])`, "g")) ?? [];
  for (const code of found) {
    const body = code.slice(0, -1);
    if (check(body) !== code.slice(-1)) continue;
    const set = Array.from({ length: GOALS_A_DAY }, (_, i) => goals.find((g) => goalCode(g.id) === body.slice(i * EACH, (i + 1) * EACH)));
    const score = LETTERS.indexOf(body.slice(-1));
    if (set.every((g) => g !== undefined) && score <= GOALS_A_DAY * 5) return { goals: set as T[], score };
  }
  return undefined;
}
