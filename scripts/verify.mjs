#!/usr/bin/env node
// Plan proof runner (docs/plan-fli-hub-mvp.md). One subcommand per CHECK; prints one result line.
// Step 0 owns this file and `step0`. Other builders add one file per subcommand under scripts/verify/,
// exporting `default async function run()` that prints its line and returns true/false. No two builders
// edit the same file.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import os from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const git = (args, cwd = ROOT) => execFileSync("git", args, { cwd }).toString().trim();

function step0() {
  const problems = [];
  let hooks = "";
  try { hooks = git(["config", "--local", "core.hooksPath"]); } catch { /* unset */ }
  if (hooks !== ".githooks") problems.push(`hooksPath is "${hooks}"`);

  // Deny test in a temporary clone: committing a rule-5 fixture value must be refused by the hook.
  const tmp = mkdtempSync(join(os.tmpdir(), "fli-hub-step0-"));
  try {
    git(["clone", "--quiet", "--no-hardlinks", ROOT, tmp]);
    git(["config", "core.hooksPath", ".githooks"], tmp);
    git(["config", "user.name", "step0-test"], tmp);
    git(["config", "user.email", "noreply@example.invalid"], tmp);
    const fake = "ghp_" + "FAKE".repeat(8) + "99";
    writeFileSync(join(tmp, "leak.mjs"), `const t = "${fake}";\n`);
    git(["add", "leak.mjs"], tmp);
    const r = spawnSync("git", ["commit", "-q", "-m", "deny test"], { cwd: tmp });
    if (r.status === 0) problems.push("hook did not refuse the deny-test commit");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (git(["status", "--porcelain"])) problems.push("work tree not clean");

  if (problems.length) { console.log("step0: FAIL; " + problems.join("; ")); return false; }
  console.log("step0: hooksPath ok; deny-test refused; tree clean");
  return true;
}

const name = process.argv[2];
let ok;
if (name === "step0") ok = step0();
else {
  const file = join(ROOT, "scripts", "verify", `${name}.mjs`);
  if (!name || !/^[a-z][a-z0-9-]*$/.test(name) || !existsSync(file)) {
    const extra = existsSync(join(ROOT, "scripts", "verify"))
      ? readdirSync(join(ROOT, "scripts", "verify")).filter(f => f.endsWith(".mjs") && !f.startsWith("_")).map(f => f.slice(0, -4)) : [];
    console.error(`usage: node scripts/verify.mjs <${["step0", ...extra].join("|")}>`);
    process.exit(2);
  }
  ok = await (await import(pathToFileURL(file).href)).default();
}
process.exit(ok ? 0 : 1);
