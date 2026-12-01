#!/usr/bin/env node
// Plan proof runner (docs/plan-fli-hub-mvp.md). One subcommand per CHECK; prints one result line.
// Step 0 owns `step0`; later builders add subcommands under scripts/verify/.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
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
  let refused = false;
  try {
    git(["clone", "--quiet", "--no-hardlinks", ROOT, tmp]);
    git(["config", "core.hooksPath", ".githooks"], tmp);
    git(["config", "user.name", "step0-test"], tmp);
    git(["config", "user.email", "noreply@example.invalid"], tmp);
    const fake = "ghp_" + "FAKE".repeat(8) + "99";
    writeFileSync(join(tmp, "leak.mjs"), `const t = "${fake}";\n`);
    git(["add", "leak.mjs"], tmp);
    const r = spawnSync("git", ["commit", "-q", "-m", "deny test"], { cwd: tmp });
    refused = r.status !== 0;
    if (!refused) problems.push("hook did not refuse the deny-test commit");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  const dirty = git(["status", "--porcelain"]);
  if (dirty) problems.push("work tree not clean");

  if (problems.length) { console.log("step0: FAIL; " + problems.join("; ")); process.exit(1); }
  console.log("step0: hooksPath ok; deny-test refused; tree clean");
}

const cmds = { step0 };
const name = process.argv[2];
if (!cmds[name]) { console.error(`usage: node scripts/verify.mjs <${Object.keys(cmds).join("|")}>`); process.exit(2); }
cmds[name]();
