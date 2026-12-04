// verify.mjs ui-rules (plan step 11, PC4; UI rules R1, R7 and R12 in docs/ui-rules.md). Static checks.
//
//   node scripts/verify.mjs ui-rules                         the hub's own files
//   node scripts/verify.mjs ui-rules <bad.css> <bad.mjs>     negative fixture: every token must FAIL
//
// Tokens, printed in this fixed order, each only in its passing form, otherwise "FAIL <name>" with the
// findings on indented lines after the result line:
//   spacing      R1: every margin*, padding*, gap, row-gap and column-gap value is 0, auto, or one of
//                4/8/12/16/24/32/48 px. Any other px, %, em or negative value fails. Unit: declarations.
//   nesting      R1: named inside/between pairs, each inside < between (inside = largest value of the
//                inside declaration, between = smallest of the between one). A pair whose selector is
//                missing fails.
//   motion       R7: every transition animates only transform and opacity; panels (the nav drawer, bar
//                popovers) take 200 to 300 ms and everything else 100 to 200 ms; the drawer's base rule
//                uses ease-in and its open rule ease-out; a prefers-reduced-motion block exists.
//   em dashes    R12: U+2014 in every tracked text file (or in the fixture string).
//   dash placeholders  R12: U+2013 in public/ (or in the fixture string).
//   us spellings R12: a fixed US word list over public/, docs/*.md and docs/evidence/*.md copy and comments.
//                Excluded: CSS property names and values (`color:`, `:center`), JS member names (`.color`),
//                inline code and fenced code in Markdown, and the quoted product label "admin center".
//   type ramp    (plan-ui-polish 12.1; H2, gap 1): every font-size, and the size inside every `font`
//                shorthand, is 12, 14, 16, 20, 24 or 32 px; `inherit` (and the other CSS-wide keywords) is
//                allowed; any other value or unit fails. Unit: declarations.
//   radii        (12.1; gap 8): every border-radius (and its corner longhands) is 0, 8 px, 12 px, 999 px or
//                50%; a var(--x) is resolved to its :root definition, which must itself be on the scale.
//                Tool-mark rules (.mk, .fli-bar-mark) are exempt (F7). Unit: declarations.
//   font stack   (12.1; H5, gap 11): no font-family (or `font` shorthand) names Inter. Exempt: the `code`
//                monospace rule. The SVG attribute in bar.js's mark function is outside the CSS array, so it
//                is never read here (F7).
// Findings are reported as file:line, never as the dash character itself.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCALE = new Set([0, 4, 8, 12, 16, 24, 32, 48]);
const SPACING_PROP = /^(margin|padding)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$|^(gap|row-gap|column-gap)$/;
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);
const US_WORDS = ["color", "colors", "colored", "colorful", "center", "centered", "centers", "centre-d",
  "organization", "organizations", "organize", "organized", "behavior", "behaviors", "favorite", "favorites",
  "analyze", "analyzed", "labeled", "labeling", "canceled", "canceling", "gray", "catalog", "catalogs",
  "modeling", "traveled", "fulfill", "license"].filter(w => !w.includes("-"));
// "license" is a verb in British English too; only the noun is wrong, so it is flagged only after "a"/"the".

// Inside/between pairs (R1, second clause). [label, inside selector, inside prop, between selector, between prop]
export const PAIRS = [
  ["tile content vs tiles", ".tile", "gap", ".tiles", "gap"],
  ["card padding vs card grid", ".tc", "padding", ".cat-grid", "gap"],
  ["chip vs chip row offset", ".chips", "gap", ".chips", "margin-top"],
  ["nav link icon vs nav section break", ".nav a", "gap", ".nav h2", "margin-top"],
  ["filter chips vs filter block", ".seg", "gap", ".seg", "margin-bottom"],
  ["card actions vs card sections", ".tc .acts", "gap", ".tc", "gap"],
  ["stat cards vs stats block", ".stats", "gap", ".stats", "margin-bottom"],
];
const PANEL = /(^|\s|,)\.nav(\s|$|,)|body\.nav-open \.nav|fli-bar-pop/;
const DRAWER_OPEN = "body.nav-open .nav";

// Comments are blanked, keeping newlines, so line numbers stay true.
export function stripCssComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " ")); }

// Flat list of {sel, decls:[{prop, value}], line} for every rule (media-query bodies included).
// lineOf maps a 1-based line in `css` to the line in the real file.
export function rules(css, file = "css", lineOf = n => n) {
  const out = [];
  const text = stripCssComments(css);
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(text))) {
    const sel = m[1].trim().replace(/^@media[^{]*$/, "").trim();
    if (!sel || sel.startsWith("@")) continue;
    const line = lineOf(text.slice(0, m.index + m[0].indexOf(m[1].trim())).split("\n").length);
    const decls = m[2].split(";").map(d => { const i = d.indexOf(":"); return i < 0 ? null :
      { prop: d.slice(0, i).trim().toLowerCase(), value: d.slice(i + 1).trim() }; }).filter(d => d && d.prop);
    out.push({ sel, decls, line, file });
  }
  return out;
}

function pxValues(value) {
  return value.split(/\s+/).filter(Boolean).map(v => {
    if (v === "0" || v === "auto") return { ok: true, px: v === "0" ? 0 : null };
    const m = /^(-?\d*\.?\d+)px$/.exec(v);
    if (!m) return { ok: false, raw: v };
    const px = parseFloat(m[1]);
    return { ok: px >= 0 && SCALE.has(px), px, raw: v };
  });
}

export function spacing(ruleList) {
  let count = 0; const bad = [];
  for (const r of ruleList) for (const d of r.decls) {
    if (!SPACING_PROP.test(d.prop)) continue;
    count++;
    const vals = pxValues(d.value.replace(/!important/, ""));
    if (vals.some(v => !v.ok)) bad.push(`${r.file}:${r.line} ${r.sel} {${d.prop}:${d.value}}`);
  }
  return { count, bad };
}

// Value of `prop` on `sel`. A side property (margin-top, padding-left, ...) is also read from its shorthand,
// using CSS's 1-to-4-value rules. Without a side, every value of the declaration is passed to `pick`.
const SIDES = { top: 0, right: 1, bottom: 2, left: 3 };
function sideOf(vals, side) {
  const v = vals.length === 1 ? [vals[0], vals[0], vals[0], vals[0]] : vals.length === 2 ? [vals[0], vals[1], vals[0], vals[1]]
    : vals.length === 3 ? [vals[0], vals[1], vals[2], vals[1]] : vals;
  return v[SIDES[side]];
}
function propPx(ruleList, sel, prop, pick) {
  const [base, side] = prop.split("-");
  const found = ruleList.filter(x => x.sel === sel).flatMap(x => x.decls).filter(d => d.prop === prop || (side && d.prop === base));
  const d = found.pop();
  if (!d) return null;
  const vals = pxValues(d.value.replace(/!important/, ""));
  if (d.prop === base && side) { const v = sideOf(vals, side); return v && typeof v.px === "number" ? v.px : null; }
  const nums = vals.filter(v => typeof v.px === "number").map(v => v.px);
  return nums.length ? pick(...nums) : null;
}

export function nesting(ruleList) {
  const bad = []; let n = 0;
  for (const [label, is, ip, bs, bp] of PAIRS) {
    const inside = propPx(ruleList, is, ip, Math.max), between = propPx(ruleList, bs, bp, Math.min);
    if (inside == null || between == null) { bad.push(`${label}: ${inside == null ? is + " {" + ip + "}" : bs + " {" + bp + "}"} missing`); continue; }
    n++;
    if (!(inside < between)) bad.push(`${label}: inside ${is} {${ip}} ${inside}px is not below between ${bs} {${bp}} ${between}px`);
  }
  return { n, bad };
}

function ms(t) { const m = /^(\d*\.?\d+)(ms|s)$/.exec(t); return m ? parseFloat(m[1]) * (m[2] === "s" ? 1000 : 1) : null; }

export function motion(ruleList, rawCss) {
  const bad = []; let n = 0;
  const eased = new Map();
  for (const r of ruleList) for (const d of r.decls) {
    if (d.prop !== "transition") continue;
    const v = d.value.replace(/!important/, "").trim();
    if (v === "none") continue;
    const panel = PANEL.test(r.sel);
    for (const part of v.split(",")) {
      n++;
      const bits = part.trim().split(/\s+/);
      const prop = bits[0], dur = ms(bits[1] || ""), ease = bits.slice(2).join(" ");
      const where = `${r.file}:${r.line} ${r.sel}`;
      if (!/^(transform|opacity)$/.test(prop)) bad.push(`${where}: animates ${prop}`);
      const [lo, hi] = panel ? [200, 300] : [100, 200];
      if (dur == null || dur < lo || dur > hi) bad.push(`${where}: ${bits[1] || "no duration"} outside ${lo}-${hi} ms`);
      eased.set(r.sel, (eased.get(r.sel) || []).concat(ease));
    }
  }
  const base = ruleList.find(r => r.sel === ".nav" && r.decls.some(d => d.prop === "transform"));
  if (!base) bad.push("drawer base rule (.nav with transform) missing");
  else if (!(eased.get(".nav") || []).some(e => /ease-in\b/.test(e) && !/ease-in-out/.test(e))) bad.push(`drawer base ${base.file}:${base.line}: no ease-in`);
  if (!(eased.get(DRAWER_OPEN) || []).some(e => /ease-out\b/.test(e))) bad.push(`drawer open rule ${DRAWER_OPEN}: no ease-out`);
  if (!/prefers-reduced-motion/.test(rawCss)) bad.push("no prefers-reduced-motion block");
  return { n, bad };
}

// ---- type ramp, radii, font stack (plan-ui-polish 12.1)
const RAMP = new Set([12, 14, 16, 20, 24, 32]);
const CSS_WIDE = /^(inherit|initial|unset|revert|revert-layer)$/i;
const MARK_SEL = /(^|[\s,>+~(])\.(mk|fli-bar-mark)\b/;
const RADIUS_PROP = /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/;

function sizeOk(tok) {
  const m = /^(\d*\.?\d+)px$/.exec(tok);
  return !!m && RAMP.has(parseFloat(m[1]));
}

// The size inside a `font` shorthand: the token before the family, written as <size> or <size>/<line-height>.
function shorthandSize(value) {
  for (const t of value.split(/\s+/)) {
    const m = /^(\d*\.?\d+(px|r?em|%|pt|vw|vh)?)(\/\S+)?$/.exec(t);
    if (m && m[2]) return m[1];
    if (/^(xx?-small|small|medium|large|xx?-large|xxx-large|smaller|larger)(\/\S+)?$/i.test(t)) return t.split("/")[0];
  }
  return null;
}

export function typeRamp(ruleList) {
  let count = 0; const bad = [];
  for (const r of ruleList) for (const d of r.decls) {
    if (d.prop !== "font-size" && d.prop !== "font") continue;
    count++;
    const v = d.value.replace(/!important/, "").trim();
    if (CSS_WIDE.test(v)) continue;
    const size = d.prop === "font" ? shorthandSize(v) : v;
    if (!size || !sizeOk(size)) bad.push(`${r.file}:${r.line} ${r.sel} {${d.prop}:${d.value}}`);
  }
  return { count, bad };
}

function rootVars(ruleList) {
  const vars = new Map();
  for (const r of ruleList) if (r.sel === ":root") for (const d of r.decls) if (d.prop.startsWith("--")) vars.set(d.prop, d.value.trim());
  return vars;
}

export function radii(ruleList) {
  let count = 0; const bad = [];
  const vars = rootVars(ruleList);
  const onScale = t => /^(0|8px|12px|999px|50%)$/.test(t);
  for (const r of ruleList) {
    if (MARK_SEL.test(r.sel)) continue;
    for (const d of r.decls) {
      if (!RADIUS_PROP.test(d.prop)) continue;
      count++;
      let v = d.value.replace(/!important/, "").trim();
      if (CSS_WIDE.test(v)) continue;
      let unresolved = false;
      v = v.replace(/var\(\s*(--[\w-]+)\s*(,[^)]*)?\)/g, (_, name) => {
        if (!vars.has(name)) { unresolved = true; return name; }
        return vars.get(name);
      });
      const toks = v.split(/[\s/]+/).filter(Boolean);
      if (unresolved || !toks.length || !toks.every(onScale)) bad.push(`${r.file}:${r.line} ${r.sel} {${d.prop}:${d.value}}${v !== d.value.trim() ? " = " + v : ""}`);
    }
  }
  return { count, bad };
}

export function fontStack(ruleList) {
  const bad = [];
  for (const r of ruleList) {
    if (r.sel === "code") continue;
    for (const d of r.decls) {
      if (d.prop !== "font-family" && d.prop !== "font") continue;
      if (/(^|[\s,"'])Inter(?=$|[\s,"'])/i.test(d.value)) bad.push(`${r.file}:${r.line} ${r.sel} {${d.prop}} names Inter`);
    }
  }
  return { bad };
}

function lineHits(text, ch, file) {
  const out = [];
  text.split(/\r?\n/).forEach((l, i) => { if (l.includes(ch)) out.push(`${file}:${i + 1}`); });
  return out;
}

function stripMarkdownCode(text) {
  return text.replace(/```[\s\S]*?```/g, m => m.replace(/[^\n]/g, " ")).replace(/`[^`\n]*`/g, m => " ".repeat(m.length));
}

export function usSpellings(text, file) {
  const out = [];
  const src = file.endsWith(".md") ? stripMarkdownCode(text) : text;
  const re = new RegExp(`\\b(${US_WORDS.join("|")})\\b`, "gi");
  src.split(/\r?\n/).forEach((line, i) => {
    let m;
    while ((m = re.exec(line))) {
      const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
      if (/[-.:#$@]\s*$/.test(before) || /^\s*[:(-]/.test(after) || /^[A-Za-z]/.test(after)) continue; // CSS/JS names
      if (/admin\s*$/i.test(before) && /^center$/i.test(m[0])) continue; // product label "admin center"
      if (/^license$/i.test(m[0]) && !/\b(a|the|this|its|their)\s+$/i.test(before)) continue; // verb is fine
      out.push(`${file}:${i + 1} "${m[0]}"`);
    }
  });
  return out;
}

function tracked() {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT }).toString().split("\0").filter(Boolean);
}
const TEXT_EXT = new Set([".md", ".js", ".mjs", ".css", ".html", ".json", ".py", ".bicep", ".yml", ".txt", ""]);

export function hubSources() {
  const css = readFileSync(join(ROOT, "public", "styles.css"), "utf8");
  const bar = readFileSync(join(ROOT, "public", "bar.js"), "utf8");
  // One CSS line per string literal in bar.js's CSS array; remember each literal's source line.
  const at = bar.indexOf("var CSS = [");
  const block = at < 0 ? "" : bar.slice(at, bar.indexOf("].join", at));
  const startLine = bar.slice(0, at).split("\n").length;
  const lits = [...block.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => ({ s: m[1], line: startLine + block.slice(0, m.index).split("\n").length - 1 }));
  const barCss = lits.map(l => l.s).join("\n");
  const demoSrc = readFileSync(join(ROOT, "public", "bar-demo.html"), "utf8");
  const dm = /<style>([\s\S]*?)<\/style>/.exec(demoSrc);
  const demoOffset = dm ? demoSrc.slice(0, dm.index + "<style>".length).split("\n").length - 1 : 0;
  return [
    { file: "public/styles.css", css },
    { file: "public/bar.js", css: barCss, lineOf: n => (lits[n - 1] || { line: n }).line },
    { file: "public/bar-demo.html", css: dm ? dm[1] : "", lineOf: n => n + demoOffset },
  ];
}

export function check({ cssSources, textFiles, dashFiles, placeholderFiles }) {
  const ruleList = cssSources.flatMap(s => rules(s.css, s.file, s.lineOf));
  const raw = cssSources.map(s => s.css).join("\n");
  const sp = spacing(ruleList), ne = nesting(ruleList), mo = motion(ruleList, raw);
  const ty = typeRamp(ruleList), ra = radii(ruleList), fs = fontStack(ruleList);
  const em = dashFiles.flatMap(f => lineHits(f.text, EM, f.file));
  const en = placeholderFiles.flatMap(f => lineHits(f.text, EN, f.file));
  const us = textFiles.flatMap(f => usSpellings(f.text, f.file));
  const tokens = [
    sp.bad.length ? ["FAIL spacing", sp.bad] : [`spacing 0 off-scale (${sp.count} declarations)`, []],
    ne.bad.length || ne.n < 4 ? ["FAIL nesting", ne.bad.length ? ne.bad : [`only ${ne.n} pairs`]] : [`nesting ok (${ne.n} pairs)`, []],
    mo.bad.length || mo.n < 1 ? ["FAIL motion", mo.bad.length ? mo.bad : ["no transitions"]] : [`motion ok (${mo.n} transitions)`, []],
    em.length ? ["FAIL em dashes", em] : ["em dashes 0", []],
    en.length ? ["FAIL dash placeholders", en] : ["dash placeholders 0", []],
    us.length ? ["FAIL us spellings", us] : ["us spellings 0", []],
    ty.bad.length || ty.count < 1 ? ["FAIL type ramp", ty.bad.length ? ty.bad : ["no font-size declarations"]] : [`type ramp 0 off-ramp (${ty.count} declarations)`, []],
    ra.bad.length || ra.count < 1 ? ["FAIL radii", ra.bad.length ? ra.bad : ["no border-radius declarations"]] : [`radii 0 off-scale (${ra.count} declarations)`, []],
    fs.bad.length ? ["FAIL font stack", fs.bad] : ["font stack ok", []],
  ];
  return { line: "ui-rules: " + tokens.map(t => t[0]).join("; "), details: tokens.filter(t => t[1].length), ok: tokens.every(t => !t[0].startsWith("FAIL")) };
}

export default async function run() {
  const args = process.argv.slice(3);
  let input;
  if (args.length) {
    const css = args.filter(a => a.endsWith(".css"));
    const mods = args.filter(a => a.endsWith(".mjs"));
    for (const a of args) if (!existsSync(resolve(process.cwd(), a))) { console.log(`ui-rules: FAIL; file missing: ${a}`); return false; }
    const strings = [];
    for (const m of mods) strings.push({ file: m, text: String((await import(pathToFileURL(resolve(process.cwd(), m)).href)).default) });
    input = {
      cssSources: css.map(f => ({ file: f, css: readFileSync(resolve(process.cwd(), f), "utf8") })),
      textFiles: strings, dashFiles: strings, placeholderFiles: strings,
    };
  } else {
    const files = tracked();
    const read = f => ({ file: f, text: readFileSync(join(ROOT, f), "utf8") });
    const textish = files.filter(f => TEXT_EXT.has(extname(f)) && existsSync(join(ROOT, f)));
    input = {
      cssSources: hubSources(),
      dashFiles: textish.map(read),
      placeholderFiles: textish.filter(f => f.startsWith("public/")).map(read),
      textFiles: textish.filter(f => f.startsWith("public/") || /^docs\/[^/]+\.md$/.test(f) || /^docs\/evidence\/[^/]+\.md$/.test(f)).map(read),
    };
  }
  const r = check(input);
  console.log(r.line);
  for (const [name, list] of r.details) {
    console.log(`  ${name.replace(/^FAIL /, "")}: ${list.length} finding(s)`);
    for (const x of list.slice(0, 80)) console.log(`    ${x}`);
    if (list.length > 80) console.log(`    (+${list.length - 80} more)`);
  }
  return r.ok;
}
