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
