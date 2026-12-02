// verify.mjs golive (plan step 9.1). Counts placeholders left in registry/tools.json, or in the file given as
// the next argument (used with test/verify-fixtures/golive-bad.json and golive-good.json).
//
// A placeholder is any string value in the JSON (at any depth, so the check does not depend on the registry's
// exact shape) that is either:
//   - a URL whose host is example.invalid or a subdomain of it (the D10 stand-ins for the AWS modules), or
//   - an owner-tbc contact (owner-tbc@example.invalid, the ownerContact stand-in).
// Each such value counts once. Passes only when the count is 0.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function countPlaceholders(value) {
  if (typeof value === "string") {
    if (/^[a-z][a-z0-9+.-]*:\/\/([^/?#@]*@)?([^/?#:]*\.)?example\.invalid(?=[:/?#]|$)/i.test(value)) return 1;
    if (/\bowner-tbc\b/i.test(value)) return 1;
    return 0;
  }
  if (Array.isArray(value)) return value.reduce((n, v) => n + countPlaceholders(v), 0);
  if (value && typeof value === "object") return Object.values(value).reduce((n, v) => n + countPlaceholders(v), 0);
  return 0;
}

export default async function run() {
  const arg = process.argv[3];
  const file = arg ? resolve(process.cwd(), arg) : join(ROOT, "registry", "tools.json");
  if (!existsSync(file)) { console.log("golive: registry missing"); return false; }
  let data;
  try { data = JSON.parse(readFileSync(file, "utf8")); }
  catch { console.log("golive: registry unreadable"); return false; }
  const n = countPlaceholders(data);
  console.log(`golive: ${n} placeholders`);
  return n === 0;
}
