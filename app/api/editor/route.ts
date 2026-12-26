import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkGoal } from "@/lib/engine/checks";
import { formatGoal } from "@/lib/goals/format";
import { goalSchema } from "@/lib/goals/schema";

/** Writes a goal file from the editor. It does nothing on the live site. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  // Another website open in the same browser must not be able to write files here.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response("Only the editor can save goals", { status: 403 });

  const result = goalSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return new Response(result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"), { status: 400 });
  const goal = result.data;
  const file = join(process.cwd(), "goals", `${goal.id}.json`);
  if (!/^[a-z0-9-]+$/.test(goal.id) || !existsSync(file)) return new Response("There is no goal with this id", { status: 404 });
  if (goal.status === "verified" && checkGoal(goal).length) return new Response("A verified goal has to pass the movement checks", { status: 400 });
  writeFileSync(file, formatGoal(goal));
  return new Response(null, { status: 204 });
}
