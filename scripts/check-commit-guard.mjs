#!/usr/bin/env node
// Names-free first-commit guard (plan docs/plan-fli-hub-mvp.md, proposed change PC1, approved by Lewis 2026-12-01).
//
// Usage:
//   node scripts/check-commit-guard.mjs --staged      scan files staged for commit (pre-commit hook)
//   node scripts/check-commit-guard.mjs --all         scan every tracked + untracked-not-ignored file
//   node scripts/check-commit-guard.mjs --self-test   every rule must catch its bad fixture (6/6)
//   --denylist <path>   optional client-name list (default %USERPROFILE%\.fli\client-denylist.txt; absent = none)
//
// Fails closed: any finding, any unreadable file, or a self-test miss exits 1.
// Patterns here are written so this file does not match its own rules (no literal secret values).

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = "test/guard-fixtures/";

const DATA_EXT = /\.(xlsx|xls|csv|las|pdf|docx|zip)$/i;
const DATA_ALLOW = [/^docs\/mockup\/shots\/[^/]+\.png$/i, /^test\/fixtures\/[^/]+\.json$/i];
const ROLE_LOCAL = new Set(["team", "lead", "owner", "support", "tbc", "noreply"]);
const SAFE_DOMAIN = /(^|\.)example\.(invalid|com)$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const GUID = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;
const SECRETS = [
  /client_secret\s*[:=]\s*["']?[^\s"']{8,}/i,
  /AccountKey=[A-Za-z0-9+/=]{20,}/,
  /sig=[A-Za-z0-9%+/=]{20,}/,
  /-{5}BEGIN [A-Z ]*PRIVATE KEY-{5}/,
  /xox[bp]-[A-Za-z0-9-]{10,}/,
  /ghp_[A-Za-z0-9]{30,}/,
  /sk-ant-[A-Za-z0-9_-]{20,}/,
  /password\s*[:=]\s*["']?[^\s"'<]{6,}/i,
];
const LABEL_SCOPE = /^(registry|content|public)\//;
const BAD_LABEL = /\bClient\s+(?![A-Z]\b)[A-Za-z][\w&.-]*/g;

function loadAllow() {
  const p = join(ROOT, "scripts/guard-allow.txt");
  if (!existsSync(p)) return new Set();
  return new Set(readFileSync(p, "utf8").split(/\r?\n/).map(s => s.trim().toLowerCase()).filter(s => s && !s.startsWith("#")));
}

function loadDenylist(path) {
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8").split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"));
}

// Returns a list of "rule N: path: detail" strings for one file.
export function scanFile(path, buf, { allow = new Set(), deny = null } = {}) {
  const p = path.replace(/\\/g, "/");
  const out = [];
  if (/(^|\/)(client-?data|clientdata)(\/|$)/i.test(p)) out.push(`rule 1: ${p}: CLIENT-DATA path`);
  if (DATA_EXT.test(p) && !DATA_ALLOW.some(r => r.test(p))) out.push(`rule 2: ${p}: data file type`);
  if (buf.includes(0)) return out; // binary: path rules only
  const text = buf.toString("utf8");
  for (const m of text.matchAll(EMAIL)) {
    const [local, domain] = m[0].split("@");
    if (!ROLE_LOCAL.has(local.toLowerCase()) && !SAFE_DOMAIN.test(domain)) out.push(`rule 3: ${p}: personal email address`);
  }
  for (const m of text.matchAll(GUID)) {
    const g = m[0].toLowerCase();
    if (!/^[0-]+$/.test(g) && !allow.has(g)) out.push(`rule 4: ${p}: GUID not on guard-allow list`);
  }
  for (const r of SECRETS) if (r.test(text)) out.push(`rule 5: ${p}: secret-shaped value (${r.source.slice(0, 14)}…)`);
  if (LABEL_SCOPE.test(p)) for (const m of text.matchAll(BAD_LABEL)) out.push(`rule 6: ${p}: client label "${m[0].slice(0, 7)}…" is not a single letter`);
  if (deny) {
    const low = text.toLowerCase();
    for (const n of deny) if (low.includes(n.toLowerCase())) out.push(`rule 7: ${p}: denylisted name`);
  }
  return out;
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
}

function filesFor(mode) {
  if (mode === "--staged") {
    return git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]).toString().split("\0").filter(Boolean)
      .map(f => ({ path: f, read: () => git(["show", `:${f}`]) }));
  }
  return git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).toString().split("\0").filter(Boolean)
    .map(f => ({ path: f, read: () => readFileSync(join(ROOT, f)) }));
}

function selfTest() {
  const fx = JSON.parse(readFileSync(join(ROOT, FIXTURES, "fixtures.json"), "utf8"));
  let caught = 0;
  const rules = [1, 2, 3, 4, 5, 6];
  for (const rule of rules) {
    const f = fx.find(x => x.rule === rule);
    const hit = f && scanFile(f.path, Buffer.from(f.content, "utf8")).some(s => s.startsWith(`rule ${rule}:`));
    if (hit) caught++; else console.error(`self-test: rule ${rule} fixture NOT caught`);
  }
  // control: a clean sample must produce no findings
  const clean = scanFile("content/clean.md", Buffer.from("Client A, owner-tbc@example.invalid, 00000000-0000-0000-0000-000000000000\n"));
  if (clean.length) { console.error("self-test: clean control produced findings:\n" + clean.join("\n")); }
  console.log(`self-test: ${caught}/${rules.length} rules caught`);
  return caught === rules.length && clean.length === 0;
}

function main() {
  const args = process.argv.slice(2);
  const di = args.indexOf("--denylist");
  const denyPath = di >= 0 ? args[di + 1] : join(os.homedir(), ".fli", "client-denylist.txt");
  const mode = args.find(a => ["--staged", "--all", "--self-test"].includes(a));
  if (!mode) { console.error("usage: --staged | --all | --self-test [--denylist <path>]"); process.exit(2); }
  if (mode === "--self-test") process.exit(selfTest() ? 0 : 1);

  const allow = loadAllow();
  const deny = loadDenylist(denyPath);
  const files = filesFor(mode).filter(f => !f.path.startsWith(FIXTURES));
  const findings = [];
  for (const f of files) {
    let buf;
    try { buf = f.read(); } catch (e) { findings.push(`unreadable: ${f.path}`); continue; }
    findings.push(...scanFile(f.path, buf, { allow, deny }));
  }
  for (const s of findings) console.error(s);
  console.log(`guard: ${files.length} files scanned; denylist: ${deny ? deny.length + " names" : "none"}; ${findings.length} findings`);
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/check-commit-guard.mjs")) main();
