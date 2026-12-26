import { notFound } from "next/navigation";
import { MovementLab } from "@/components/MovementLab";
import { loadGoals } from "@/lib/goals/load";

const ORDER = ["maradona-1986", "roberto-carlos-1997", "bergkamp-1998"];

export default function LabPage() {
  // This page shows answers and drafts. It only exists on your own computer.
  if (process.env.NODE_ENV === "production") notFound();
  const goals = loadGoals().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return <MovementLab goals={goals} />;
}
