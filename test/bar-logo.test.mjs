// The bar's brand uses the official FLI vector logo, not a text wordmark.
// test/fixtures/fli-logo.svg is an unchanged copy of the brand folder's
// assets/brand/logo/fli-logo.svg. On the dark bar the same paths are recoloured
// (INTEGRITY in white), per that folder's README; nothing is redrawn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const bar = readFileSync(join(ROOT, "public", "bar.js"), "utf8");
const official = readFileSync(join(ROOT, "test", "fixtures", "fli-logo.svg"), "utf8");
// The logo block only: bar.js has other <path/> elements in its icons.
const logo = (bar.match(/<svg class="fli-bar-logo"[\s\S]*?<\/svg>/) || [""])[0];

const paths = s => s.match(/<path\b[^>]*\/>/g) || [];
const group = (s, id) => {
  const m = s.match(new RegExp('<g id="' + id + '" fill="(#[0-9A-Fa-f]{6})">([\\s\\S]*?)</g>'));
  return m ? { fill: m[1].toUpperCase(), paths: paths(m[2]) } : null;
};

test("brand has no text wordmark", () => {
  assert.doesNotMatch(bar, /<b>FRONTLINE<\/b>|<i>INTEGRITY<\/i>/);
});

test("brand holds the official logo paths unchanged", () => {
  assert.match(bar, /viewBox="0 0 133\.978 26\.788"/);
  const want = paths(official);
  assert.equal(want.length, 22); // 4 speed lines, 9 FRONTLINE letters, 9 INTEGRITY letters
  assert.deepEqual(paths(logo), want);
});

test("logo is recoloured for the dark bar: INTEGRITY white, FRONTLINE teal, speed lines grey", () => {
  for (const [id, fill] of [["speed-lines", "#E0DFDE"], ["frontline", "#5EC3E7"], ["integrity", "#FFFFFF"]]) {
    const g = group(logo, id);
    assert.ok(g, "group " + id);
    assert.equal(g.fill, fill, id);
    assert.deepEqual(g.paths, group(official, id).paths, id);
  }
});

test("brand link keeps its label and the Hub text; logo is decorative", () => {
  assert.match(bar, /aria-label="Frontline Integrity Hub, home"/);
  assert.match(bar, /<span class="fli-bar-hub" aria-hidden="true">Hub<\/span>/);
  assert.match(bar, /<svg class="fli-bar-logo"[^>]*aria-hidden="true"[^>]*focusable="false"/);
});
