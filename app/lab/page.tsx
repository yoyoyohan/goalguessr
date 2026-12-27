import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "../globals.css";
import { notFound } from "next/navigation";
import { MovementLab } from "@/components/MovementLab";
import { loadGoals } from "@/lib/goals/load";

const ORDER = [
  "pavard-2018",
  "kroos-2018",
  "bergkamp-2002",
  "roberto-carlos-1997",
  "neymar-2011",
  "rakitic-2018",
  "suarez-2013",
  "calhanoglu-2014",
  "messi-2017",
  "ronaldo-2018",
  "maradona-1986",
];

export default function LabPage() {
  // This page shows answers and drafts. It only exists on your own computer.
  if (process.env.NODE_ENV === "production") notFound();
  const goals = loadGoals().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return <MovementLab goals={goals} />;
}
