/** Lower case, no accents, no punctuation, so "Çalhanoğlu" and "calhanoglu" are the same. */
export function plain(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isCorrect(guess: string, accepted: string[]): boolean {
  const g = plain(guess);
  return g !== "" && accepted.some((a) => plain(a) === g);
}

/** Players whose first, last or any other name starts with what was typed. */
export function suggest(typed: string, players: string[], limit = 5): string[] {
  const q = plain(typed);
  if (q.length < 2) return [];
  const rank = (name: string) => {
    const n = plain(name);
    if (n.startsWith(q)) return 0;
    return ` ${n}`.includes(` ${q}`) ? 1 : 2;
  };
  return players
    .map((name) => ({ name, r: rank(name) }))
    .filter((p) => p.r < 2)
    .sort((a, b) => a.r - b.r || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((p) => p.name);
}

/** One or two letters out, so worth telling the player they nearly have it. */
export function nearly(guess: string, accepted: string[]): boolean {
  const g = plain(guess);
  return accepted.some((a) => {
    const n = plain(a);
    return n.length > 3 && g !== n && distance(g, n) <= (n.length > 6 ? 2 : 1);
  });
}

/** How many letters have to be added, dropped or changed to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
