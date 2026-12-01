// verify subcommand (Builder A): the CI workflow exists and runs npm test only (plan step 1, P2).
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export default async function run(path = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".github", "workflows", "test.yml")) {
  if (!existsSync(path)) { console.log("ci: workflow missing"); return false; }
  const runs = [...readFileSync(path, "utf8").matchAll(/^\s*-?\s*run:\s*(.+)$/gm)].map(m => m[1].trim());
  if (runs.length === 1 && runs[0] === "npm test") { console.log("ci: workflow runs npm test"); return true; }
  console.log(`ci: workflow run steps are ${JSON.stringify(runs)}, expected only "npm test"`);
  return false;
}
