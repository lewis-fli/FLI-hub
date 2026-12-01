#!/usr/bin/env node
// Desktop release check (plan step 4, PC2 approved by Lewis 2026-12-01). Runs on Lewis's machine only:
// kept out of npm test and CI because the release folders are local paths.
//
//   node scripts/release-check.mjs --cga <cga releases dir> --rotate <rotate dist dir>
//
// CGA: registry version must equal the highest ^v\d+(\.\d+)*$ folder name (new-preview-* ignored), and the
//      artifact's sha256 must equal its record in registry/releases.json.
// Rotate: the tool has no version of its own; the artifact's sha256 must equal the record for the registry's
//      hub-assigned label. A different hash = a new build that has not been released.
// Prints one line; exits 1 on any mismatch or missing file.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function highestVersionFolder(names) {
  const vs = names.filter(n => /^v\d+(\.\d+)*$/.test(n));
  const key = n => n.slice(1).split(".").map(Number);
  vs.sort((a, b) => {
    const x = key(a), y = key(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? 0) - (y[i] ?? 0);
      if (d) return d;
    }
    return 0;
  });
  return vs.at(-1) ?? null;
}

const sha256 = p => createHash("sha256").update(readFileSync(p)).digest("hex");

export function check({ cgaDir, rotateDir, tools, releases }) {
  const parts = [];
  let ok = true;
  const rec = (id, version) => releases.find(r => r.id === id && r.version === version);
  const tool = id => tools.find(t => t.id === id);

  if (cgaDir) {
    const t = tool("rapid-cga");
    const latest = existsSync(cgaDir) ? highestVersionFolder(readdirSync(cgaDir)) : null;
    const r = rec("rapid-cga", t?.version);
    let line = `cga: registry ${t?.version} = latest ${latest}`;
    if (!latest || latest !== t?.version) { ok = false; line = `cga: registry ${t?.version} != latest ${latest}`; }
    else if (!r) { ok = false; line += "; no release record"; }
    else {
      const f = join(cgaDir, r.artifact);
      if (!existsSync(f)) { ok = false; line += "; artifact missing"; }
      else if (sha256(f) !== r.sha256) { ok = false; line += "; artifact sha256 differs from release record"; }
      else if (r.published !== t.published) { ok = false; line += "; published differs from release record"; }
    }
    parts.push(line);
  }
  if (rotateDir) {
    const t = tool("rotate-coordinates");
    const r = rec("rotate-coordinates", t?.version);
    let line;
    if (!r) { ok = false; line = `rotate: no release record for ${t?.version}`; }
    else {
      const f = join(rotateDir, r.artifact);
      if (!existsSync(f)) { ok = false; line = `rotate: artifact missing`; }
      else if (sha256(f) !== r.sha256) { ok = false; line = `rotate: artifact changed since ${t.version}; add a release record`; }
      else if (r.published !== t.published) { ok = false; line = `rotate: published differs from release record`; }
      else line = `rotate: registry ${t.version} = artifact sha256 ok`;
    }
    parts.push(line);
  }
  return { ok, line: parts.join("; ") };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/release-check.mjs")) {
  const a = process.argv.slice(2);
  const arg = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const cgaDir = arg("--cga"), rotateDir = arg("--rotate");
  if (!cgaDir && !rotateDir) { console.error("usage: --cga <dir> and/or --rotate <dir>"); process.exit(2); }
  const tools = JSON.parse(readFileSync(join(ROOT, "registry/tools.json"), "utf8"));
  const releases = JSON.parse(readFileSync(join(ROOT, "registry/releases.json"), "utf8"));
  const { ok, line } = check({ cgaDir, rotateDir, tools, releases });
  console.log(line);
  process.exit(ok ? 0 : 1);
}
