// verify.mjs bicep-secrets (plan step 7). Checks infra/main.bicep, or the file given as the next argument
// (used to prove it fails on test/verify-fixtures/bicep-secrets-bad.bicep).
//
// Comments are stripped first (string-aware, so 'https://...' survives), so prose about secrets in comments
// does not count. Then:
//   secret params     params with a @secure() decorator, or whose name contains secret / password / passwd /
//                     pwd / credential / apikey / accountkey / connectionstring / token.
//   *_SECRET settings string literals that look like a setting name containing SECRET (for example the
//                     default MICROSOFT_PROVIDER_AUTHENTICATION_SECRET); Key Vault references
//                     ('@Microsoft.KeyVault(') are counted separately and also fail.
//   override setting  clientSecretSettingName resolves (literal or var) to OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID,
//                     and an app setting with that name has a value taken from an identity's
//                     properties.clientId.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OVERRIDE = "OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID";
const SECRET_NAME = /secret|password|passwd|pwd|credential|apikey|accountkey|connectionstring|token/i;

// Remove // and /* */ comments outside single-quoted strings (Bicep strings use ' with \ escapes; '''
// multi-line strings contain no escapes).
export function stripComments(src) {
  let out = "", i = 0;
  while (i < src.length) {
    if (src.startsWith("'''", i)) {
      const end = src.indexOf("'''", i + 3);
      const stop = end < 0 ? src.length : end + 3;
      out += src.slice(i, stop); i = stop; continue;
    }
    const c = src[i];
    if (c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== "'") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (src.startsWith("/*", i)) { const end = src.indexOf("*/", i + 2); i = end < 0 ? src.length : end + 2; continue; }
    out += c; i++;
  }
  return out;
}

export function check(src) {
  const text = stripComments(src);
  const lines = text.split(/\r?\n/);

  // secret params
  const secretParams = [];
  lines.forEach((line, i) => {
    const m = /^\s*(.*?)\bparam\s+(\w+)\s/.exec(line);
    if (!m) return;
    let secure = /@secure\(\)/i.test(m[1]);
    for (let k = i - 1; k >= 0 && /^\s*@/.test(lines[k]); k--) if (/^\s*@secure\(\)/i.test(lines[k])) secure = true;
    if (secure || SECRET_NAME.test(m[2])) secretParams.push(m[2]);
  });

  // literals
  const literals = [...text.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]);
  const secretSettings = literals.filter(s => /^[A-Za-z0-9_.-]*SECRET[A-Za-z0-9_.-]*$/i.test(s));
  const keyVaultRefs = literals.filter(s => /@Microsoft\.KeyVault\(/i.test(s));

  // override setting
  const vars = new Map([...text.matchAll(/\bvar\s+(\w+)\s*=\s*'([^']*)'/g)].map(m => [m[1], m[2]]));
  const val = tok => (tok.startsWith("'") ? tok.slice(1, -1) : vars.get(tok));
  const csn = [...text.matchAll(/clientSecretSettingName:\s*('[^']*'|\w+)/g)].map(m => val(m[1]));
  const settingOk = [...text.matchAll(/name:\s*('[^']*'|\w+)\s*\r?\n\s*value:\s*([^\r\n]+)/g)]
    .some(m => val(m[1]) === OVERRIDE && /\.properties\.clientId\b/.test(m[2]));
  const override = csn.length > 0 && csn.every(v => v === OVERRIDE) && settingOk;

  return { secretParams, secretSettings, keyVaultRefs, override };
}

export default async function run() {
  const arg = process.argv[3];
  const file = arg ? resolve(process.cwd(), arg) : join(ROOT, "infra", "main.bicep");
  if (!existsSync(file)) { console.log(`bicep-secrets: FAIL; file missing: ${arg || "infra/main.bicep"}`); return false; }
  const r = check(readFileSync(file, "utf8"));
  const ok = !r.secretParams.length && !r.secretSettings.length && !r.keyVaultRefs.length && r.override;
  const core = `${r.secretParams.length} secret params; ${r.secretSettings.length} *_SECRET settings; override setting ${r.override ? "present" : "missing"}`;
  if (ok) { console.log(`bicep-secrets: ${core}`); return true; }
  const detail = [
    r.secretParams.length ? `params: ${r.secretParams.join(",")}` : "",
    r.secretSettings.length ? `settings: ${r.secretSettings.join(",")}` : "",
    r.keyVaultRefs.length ? `${r.keyVaultRefs.length} key vault refs` : "",
  ].filter(Boolean).join("; ");
  console.log(`bicep-secrets: FAIL; ${core}${detail ? "; " + detail : ""}`);
  return false;
}
