import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { goalSchema, type Goal } from "./schema";

const FOLDER = join(process.cwd(), "goals");

/** Reads one goal file. Throws a readable message if its shape is wrong. */
export function parseGoal(name: string, text: string): Goal {
  const result = goalSchema.safeParse(JSON.parse(text));
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join(".") || "(file)"}: ${i.message}`);
    throw new Error(`${name} does not match the goal format:\n${lines.join("\n")}`);
  }
  return result.data;
}

export function loadGoals(): Goal[] {
  return readdirSync(FOLDER)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const goal = parseGoal(f, readFileSync(join(FOLDER, f), "utf8"));
      if (goal.id !== basename(f, ".json")) throw new Error(`${f}: the id inside is "${goal.id}", but it must match the file name`);
      return goal;
    });
}
