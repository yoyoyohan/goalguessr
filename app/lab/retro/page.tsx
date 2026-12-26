import "@fontsource/shrikhand/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@/components/retro/retro.css";
import { notFound } from "next/navigation";
import { RetroGame } from "@/components/retro/RetroGame";
import { loadGoals } from "@/lib/goals/load";

const DAY = ["ronaldo-2018", "pavard-2018", "messi-2017", "neymar-2011", "suarez-2013"];

export default function RetroPreview() {
  // Design preview: the answers are in the page, so it only exists on your own computer.
  if (process.env.NODE_ENV === "production") notFound();
  const goals = loadGoals();
  return <RetroGame goals={DAY.map((id) => goals.find((g) => g.id === id)!)} />;
}
