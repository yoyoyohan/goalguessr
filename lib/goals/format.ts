import type { Goal } from "./schema";

/** Goal files keep one point per line, so they stay readable and changes are easy to compare. */
export function formatGoal(goal: Goal): string {
  return `${JSON.stringify(goal, null, 2)
    .replace(/\{\s*("(?:t|type|x)": [^{}[\]]*?)\s*\}/g, (_, inside: string) => `{ ${inside.replace(/\s*\n\s*/g, " ")} }`)
    .replace(/\[\s*(-?[\d.]+(?:,\s*-?[\d.]+)+)\s*\]/g, (_, inside: string) => `[${inside.replace(/\s+/g, " ")}]`)}\n`;
}
