"use client";

import { Editor } from "@/components/editor/Editor";
import type { Goal } from "@/lib/goals/schema";

async function save(goal: Goal) {
  const answer = await fetch("/api/editor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(goal) });
  if (!answer.ok) throw new Error(`Not saved: ${await answer.text()}`);
}

export const EditorPage = ({ goals }: { goals: Goal[] }) => <Editor goals={goals} onSave={save} youtube />;
