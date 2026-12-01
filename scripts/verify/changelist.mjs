// verify.mjs changelist (plan step 6). Checks docs/change-list-entra-dns.md, or the file given as the next
// argument (used to prove it fails on test/verify-fixtures/changelist-bad.md).
//
// Rules:
//   Items     An item is a level-2 heading "## N. <title>". There must be exactly 9, numbered 1..9 in order,
//             and each item's section must contain the four labelled paragraphs **What.**, **Exact value.**,
//             **Why.** and **Undo.** (the plan asks for exact values, the reason and how to undo it).
//   FIC       Item 3's section must contain the issuer https://login.microsoftonline.com/<tenantID>/v2.0,
//             the audience api://AzureADTokenExchange, and a line naming the subject as the object (principal)
//             ID. Item 4's section must name OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID and "client ID".
//   Secrets   Every line that mentions "secret" (any case, any word form) must also carry a negation word:
//             no, not, never, without, none, zero, 0, or a "n't" contraction. A line that talks about a secret
//             without negating it fails, so the list cannot ask anyone to create one.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LABELS = ["**What.**", "**Exact value.**", "**Why.**", "**Undo.**"];
const NEGATION = /\b(no|not|never|without|none|zero|0)\b|n't\b/i;

export function check(text) {
  const problems = [];
  const lines = text.split(/\r?\n/);

  // Items
  const heads = [];
  lines.forEach((l, i) => { const m = /^##\s+(\d+)\.\s+\S/.exec(l); if (m) heads.push({ n: Number(m[1]), at: i }); });
  const sections = new Map();
  heads.forEach((h, k) => sections.set(h.n, lines.slice(h.at, k + 1 < heads.length ? heads[k + 1].at : lines.length)));
  if (heads.length !== 9) problems.push(`${heads.length} items (want 9)`);
  heads.forEach((h, k) => { if (h.n !== k + 1) problems.push(`item ${k + 1} numbered ${h.n}`); });
  for (const [n, sec] of sections) {
    const missing = LABELS.filter(lab => !sec.some(l => l.trimStart().startsWith(lab)));
    if (missing.length) problems.push(`item ${n} missing ${missing.join(" ")}`);
  }

  // FIC values in item 3, override setting in item 4
  const s3 = (sections.get(3) || []).join("\n");
  if (!/https:\/\/login\.microsoftonline\.com\/<tenantID>\/v2\.0/.test(s3)) problems.push("fic issuer missing");
  if (!/api:\/\/AzureADTokenExchange/.test(s3)) problems.push("fic audience missing");
  if (!(sections.get(3) || []).some(l => /subject/i.test(l) && /object \(principal\) ID/i.test(l))) problems.push("fic subject (object/principal ID) missing");
  const s4 = (sections.get(4) || []).join("\n");
  if (!/OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID/.test(s4) || !/client ID/.test(s4)) problems.push("item 4 override setting / client ID missing");

  // Secret mentions must be negations
  const bad = [];
  lines.forEach((l, i) => { if (/secret/i.test(l) && !NEGATION.test(l)) bad.push(i + 1); });
  if (bad.length) problems.push(`non-negated secret mention on line(s) ${bad.join(",")}`);

  return { items: heads.length, problems };
}

export default async function run() {
  const arg = process.argv[3];
  const file = arg ? resolve(process.cwd(), arg) : join(ROOT, "docs", "change-list-entra-dns.md");
  if (!existsSync(file)) { console.log(`changelist: FAIL; file missing: ${arg || "docs/change-list-entra-dns.md"}`); return false; }
  const { items, problems } = check(readFileSync(file, "utf8"));
  if (problems.length) { console.log(`changelist: FAIL; ${problems.join("; ")}`); return false; }
  console.log(`changelist: ${items} items; fic issuer/subject/audience present; secret mentions are negations only`);
  return true;
}
