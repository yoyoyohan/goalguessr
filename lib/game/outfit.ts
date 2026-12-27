/** The player's own figure. Everything here is our own design: no real makers, clubs or people. */
export const PATTERNS = ["plain", "stripes", "hoops", "sash", "halves", "chevron", "pinstripes", "fade"] as const;
export type Pattern = (typeof PATTERNS)[number];
export const HAIR = ["short", "buzz", "curls", "bun", "ponytail", "mohawk", "none"] as const;
export type Hair = (typeof HAIR)[number];

export type Boot = { id: string; name: string; upper: string; accent: string; sole: string; /** A knitted sock that covers the ankle. */ high?: boolean; /** Old leather with a fold-over tongue. */ tongue?: boolean; rank: number };

export type Outfit = {
  pattern: Pattern;
  shirt: string;
  second: string;
  shorts: string;
  socks: string;
  boots: string;
  skin: string;
  hair: Hair;
  hairColour: string;
  name: string;
  number: number;
};

export const FABRIC = ["#d23f2c", "#8c1f3a", "#e67a2c", "#f0b32f", "#2f8a4b", "#7fd1b0", "#3f8f9f", "#7cc4f0", "#2b3a68", "#6b3fa0", "#f29ac0", "#f8efd8", "#ffffff", "#1c1a17"];
export const SKINS = ["#f6d3b3", "#e9b98c", "#cf9563", "#a86d42", "#7c4a2b", "#533020"];
export const HAIR_COLOURS = ["#1c1512", "#4a2d1b", "#8a5a2b", "#d9b45b", "#b8452a", "#e8e4da", "#3f8f9f", "#e667a0"];

export const BOOTS: Boot[] = [
  { id: "black", name: "Old faithful", upper: "#201d1b", accent: "#f8efd8", sole: "#e9dfc4", tongue: true, rank: 0 },
  { id: "white", name: "Fresh pair", upper: "#f7f6f1", accent: "#2b3a68", sole: "#c9d3dc", rank: 0 },
  { id: "comet", name: "Comet", upper: "#ff5a36", accent: "#ffe14d", sole: "#2a2320", rank: 1 },
  { id: "lagoon", name: "Lagoon", upper: "#1fb5b0", accent: "#0d3b52", sole: "#eafcf6", high: true, rank: 2 },
  { id: "chalkboard", name: "Tan leather", upper: "#9a5a2c", accent: "#3b2013", sole: "#f0dfb8", tongue: true, rank: 3 },
  { id: "volt", name: "Lightning", upper: "#d8f23a", accent: "#22262e", sole: "#22262e", high: true, rank: 4 },
  { id: "orchid", name: "Orchid", upper: "#e84fa0", accent: "#4b1f7a", sole: "#ffd3ea", rank: 5 },
  { id: "gold", name: "Golden boot", upper: "#e8b32c", accent: "#fff3c2", sole: "#8a5a10", rank: 7 },
];

export const NEW_OUTFIT: Outfit = { pattern: "plain", shirt: "#2b3a68", second: "#f0b32f", shorts: "#ffffff", socks: "#2b3a68", boots: "black", skin: SKINS[2], hair: "short", hairColour: HAIR_COLOURS[0], name: "", number: 10 };

/** Letters for the back of a shirt. */
export const backName = (text: string) => text.toUpperCase().replace(/[^\p{L}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trimStart().slice(0, 12);

const colour = (c: unknown, fallback: string) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback);
const one = <T,>(list: readonly T[], x: unknown, fallback: T) => (list.includes(x as T) ? (x as T) : fallback);

/** Whatever was saved, made safe to draw. Boots that are not unlocked fall back to the first pair. */
export function readOutfit(saved: Partial<Outfit> | undefined, rank: number): Outfit {
  const s = saved ?? {};
  const n = NEW_OUTFIT;
  return {
    pattern: one(PATTERNS, s.pattern, n.pattern),
    shirt: colour(s.shirt, n.shirt),
    second: colour(s.second, n.second),
    shorts: colour(s.shorts, n.shorts),
    socks: colour(s.socks, n.socks),
    boots: BOOTS.find((b) => b.id === s.boots && b.rank <= rank)?.id ?? BOOTS[0].id,
    skin: colour(s.skin, n.skin),
    hair: one(HAIR, s.hair, n.hair),
    hairColour: colour(s.hairColour, n.hairColour),
    name: backName(String(s.name ?? "")),
    number: Number.isInteger(s.number) && s.number! >= 0 && s.number! <= 99 ? s.number! : n.number,
  };
}
export const bootsFor = (outfit: Outfit) => BOOTS.find((b) => b.id === outfit.boots) ?? BOOTS[0];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
/** A surprise kit. Keeps the person: skin, hair, name and number. */
export const shuffleKit = (o: Outfit, rank: number): Outfit => {
  const shirt = pick(FABRIC);
  return { ...o, pattern: pick(PATTERNS), shirt, second: pick(FABRIC.filter((c) => c !== shirt)), shorts: pick(FABRIC), socks: pick(FABRIC), boots: pick(BOOTS.filter((b) => b.rank <= rank)).id };
};
