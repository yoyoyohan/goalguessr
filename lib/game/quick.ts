import type { Goal } from "../goals/schema";
import { isCorrect } from "./match";
import { shuffled } from "./random";

export const OPTIONS = 4;
export const CLOCK = { start: 45, right: 4, wrong: -5 };

/** Well-known scorers and roughly when they were at the top. They fill in when the goals have too few names from the same years. */
const FILLERS: [name: string, from: number, to: number][] = [
  ["Zico", 1976, 1988], ["Michel Platini", 1976, 1987], ["Karl-Heinz Rummenigge", 1976, 1988], ["Gary Lineker", 1984, 1993], ["Marco van Basten", 1984, 1993],
  ["Jürgen Klinsmann", 1986, 1998], ["Roberto Baggio", 1988, 2003], ["Romário", 1988, 2004], ["Gabriel Batistuta", 1991, 2003], ["Alan Shearer", 1992, 2006],
  ["Raúl", 1995, 2010], ["Rivaldo", 1996, 2004], ["Thierry Henry", 1998, 2011], ["David Beckham", 1996, 2010], ["Zinedine Zidane", 1994, 2006],
  ["Ronaldinho", 1999, 2011], ["Andriy Shevchenko", 1998, 2009], ["Didier Drogba", 2003, 2014], ["Frank Lampard", 2001, 2014], ["Steven Gerrard", 2000, 2014],
  ["Wayne Rooney", 2003, 2017], ["Samuel Eto'o", 2003, 2014], ["Zlatan Ibrahimović", 2004, 2021], ["David Villa", 2005, 2015], ["Arjen Robben", 2004, 2018],
  ["Karim Benzema", 2008, 2023], ["Edinson Cavani", 2010, 2022], ["Robert Lewandowski", 2011, 2026], ["Antoine Griezmann", 2013, 2025], ["Eden Hazard", 2011, 2020],
  ["Mohamed Salah", 2014, 2026], ["Harry Kane", 2014, 2026], ["Kylian Mbappé", 2016, 2026], ["Kevin De Bruyne", 2014, 2025], ["Marcus Rashford", 2016, 2026], ["Erling Haaland", 2019, 2026],
];

/** The scorer and three others who could have done it: from the same years, and never two names for one person. */
export function options(goal: Goal, goals: Goal[], random: () => number = Math.random): string[] {
  const names = new Map<string, number>();
  for (const g of goals) names.set(g.scorer, Math.min(Math.abs(g.year - goal.year), names.get(g.scorer) ?? Infinity));
  for (const [name, from, to] of FILLERS) if (!names.has(name)) names.set(name, goal.year < from ? from - goal.year : goal.year > to ? goal.year - to : 1);
  const others = shuffled([...names].filter(([name]) => name !== goal.scorer && !isCorrect(name, goal.acceptedAnswers)), random)
    .map(([name, gap]) => ({ name, gap: Math.max(gap, 4) }))
    .sort((a, b) => a.gap - b.gap)
    .slice(0, OPTIONS - 1)
    .map((o) => o.name);
  return shuffled([goal.scorer, ...others], random);
}

export type Theme = { id: string; name: string; test: (g: Goal) => boolean };
const tagged = (...tags: string[]) => (g: Goal) => g.tags.some((t) => tags.includes(t));
export const THEMES: Theme[] = [
  { id: "all", name: "Anything goes", test: () => true },
  { id: "world-cup", name: "World Cup", test: (g) => g.competition === "World Cup" },
  { id: "champions", name: "Champions League", test: (g) => g.competition === "Champions League" },
  { id: "solo", name: "Solo runs", test: tagged("solo-run") },
  { id: "air", name: "Volleys and headers", test: tagged("volley", "header", "bicycle-kick") },
  { id: "range", name: "From distance", test: tagged("long-range", "free-kick") },
  { id: "late", name: "Late winners", test: tagged("late-winner", "last-minute") },
  { id: "niche", name: "Proper ball knowledge", test: (g) => g.difficulty >= 3 },
];
/** A theme with fewer goals than this is left out. */
export const THEME_MIN = 3;
