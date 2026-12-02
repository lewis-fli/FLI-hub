// Shared helper for the *-tests verify subcommands (Builder A). Not a subcommand itself (leading underscore).
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Runs one test file with the TAP reporter; prints "<name>: pass N, fail M"; true only if N >= min and M == 0.
export function runSuite(name, file, min) {
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", file], { cwd: ROOT, encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || "");
  const pass = Number((/^# pass (\d+)/m.exec(out) || [])[1] ?? -1);
  const fail = Number((/^# fail (\d+)/m.exec(out) || [])[1] ?? -1);
  console.log(`${name}: pass ${pass}, fail ${fail}`);
  return pass >= min && fail === 0 && r.status === 0;
}
