import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@/components/editor/editor.css";
import { notFound } from "next/navigation";
import { loadGoals } from "@/lib/goals/load";
import { EditorPage } from "./EditorPage";

export default function Page() {
  // The editor shows answers and changes files. It only exists on your own computer.
  if (process.env.NODE_ENV === "production") notFound();
  return <EditorPage goals={loadGoals()} />;
}
