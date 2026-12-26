import { checkGoal } from "../lib/engine/checks";
import { loadGoals } from "../lib/goals/load";

const goals = loadGoals();
if (goals.length === 0) {
  console.log("No goal files found in the goals folder.");
  process.exit(1);
}

let failed = 0;
for (const goal of goals) {
  const problems = checkGoal(goal);
  if (problems.length === 0) {
    console.log(`PASS  ${goal.id} (${goal.status})`);
    continue;
  }
  failed++;
  console.log(`FAIL  ${goal.id} (${goal.status})`);
  for (const p of problems) console.log(`      ${p.t.toFixed(2)}s  ${p.player}: ${p.message}`);
}
if (failed) {
  console.log(`\n${failed} goal file(s) failed the movement checks.`);
  process.exit(1);
}
console.log("\nAll goal files pass the movement checks.");
