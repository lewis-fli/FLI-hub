// Summarises an audit file into the measured gap figures (plan-ui-polish 12.2).
//
//   node docs/ui-polish/summarise.mjs                          audit.json -> summary.json (the fb3cbcf proposal figures)
//   node docs/ui-polish/summarise.mjs <audit-x.json>           prints the summary; writes nothing
//   node docs/ui-polish/summarise.mjs <audit-x.json> --line    prints the polish line; writes nothing
//   ... --line --why                                           also prints what each non-zero count is made of
//
// The polish line is defined once in docs/plan-ui-polish.md ("The polish line"). Scope notes (rulings by
// Claude, recorded in audit-log): not-monitored and group IDs are counted on Home, All tools and Search (the
// admin health column keeps "not monitored", which ui_check's admin token requires); section gap is the
// smallest gap between Home's blocks at 1440 (see audit.py); counts are summed over both widths.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const fileArg = args.find(a => !a.startsWith("--"));
const LINE = args.includes("--line"), WHY = args.includes("--why");
const src = fileArg ? resolve(process.cwd(), fileArg) : new URL("./audit.json", import.meta.url);
const a = JSON.parse(readFileSync(src, "utf8"));

const u = x => [...new Set(x)];
const sizes = {}, lhBad = [], crBad = [], tiny = [], t24 = [], off = {}, bnd = [], foc = [], hs = {}, dens = {};
let t44 = 0, t48 = 0, tN = 0, focN = 0;
const spaceVals = {};
for (const [k, r] of Object.entries(a)) {
  for (const t of r.texts) {
    sizes[t.fs] = (sizes[t.fs] || 0) + 1;
    if (t.fs < 12) tiny.push(`${k} ${t.el} ${t.fs}px`);
    if (t.lh && t.fs <= 18 && t.lh / t.fs < 1.4) lhBad.push(`${k} ${t.el} ${t.fs}/${t.lh}`);
    if (t.cr !== null && !t.inactive && t.cr < t.need) crBad.push(`${k} ${t.el} ${t.cr}:1 (needs ${t.need}:1)`);
  }
  for (const t of r.targets) {
    if (t.inline) continue;
    tN++;
    if (t.w < 24 || t.h < 24) t24.push(`${k} ${t.el} ${t.w}x${t.h}`);
    if (Math.min(t.w, t.h) < 44) t44++;
    if (Math.min(t.w, t.h) < 48) t48++;
  }
  for (const [v, w] of Object.entries(r.off)) off[v] = off[v] || `${k} ${w}`;
  for (const [v, n] of Object.entries(r.spacing)) spaceVals[v] = (spaceVals[v] || 0) + n;
  for (const b of r.bounds) if (b.kind === "control" && (b.border || 0) < 3 && (b.fill || 1) < 3) bnd.push(`${k} ${b.el} border ${b.border}:1 fill ${b.fill}:1`);
  for (const f of r.focus) {
    focN++;
    if (!f.ow && !f.ring) foc.push(`${k} ${f.el} no indicator`);
    else if (f.cr !== null && f.cr < 3) foc.push(`${k} ${f.el} indicator ${f.cr}:1`);
    else if (f.ow && f.ow < 2) foc.push(`${k} ${f.el} outline ${f.ow}px`);
  }
  hs[k] = r.hs;
  dens[k] = { contentWidth: r.contentWidth, vw: r.vw, scrollH: r.scrollH, radii: r.radii, shadows: r.shadows, body: `${r.body.fs}/${r.body.lh}`, family: r.body.family.slice(0, 70) };
}
const out = {
  sizes: Object.fromEntries(Object.entries(sizes).sort((x, y) => x[0] - y[0])),
  tiny: u(tiny), lineHeight: u(lhBad), contrast: u(crBad),
  targets: { total: tN, under24: u(t24), under44: t44, under48: t48 },
  spacingOffGrid: off, spacingValues: Object.fromEntries(Object.entries(spaceVals).sort((x, y) => x[0] - y[0])),
  boundaries: u(bnd), focus: { checked: focN, problems: u(foc) }, headings: hs, density: dens,
};

if (LINE) {
  const RAMP = new Set(["12/16", "14/20", "16/24", "20/28", "24/32", "32/40"]);
  const ON = new Set([12, 14, 16, 20, 24, 32]);
  const num = x => String(Math.round(x * 100) / 100);
  const get = (key, f) => (a[key] ? a[key][f] : null);
  const why = {};
  const note = (name, item) => (why[name] = why[name] || []).push(item);
  const typeTexts = Object.entries(a).flatMap(([k, r]) => r.texts.filter(t => !t.ex).map(t => ({ k, ...t })));
  const sz = u(typeTexts.map(t => t.fs)).sort((x, y) => x - y).map(num);
  const under12 = typeTexts.filter(t => t.fs < 12);
  under12.forEach(t => note("under12", `${t.k} ${t.el} ${t.fs}`));
  const offRamp = typeTexts.filter(t => {
    if (t.lh == null) return !(t.ctl && ON.has(t.fs));  // UA "normal" on a single-line control: fine if its size is on the ramp
    return !RAMP.has(`${num(t.fs)}/${num(t.lh)}`);
  });
  offRamp.forEach(t => note("line pairs off-ramp", `${t.k} ${t.el} ${t.fs}/${t.lh ?? "normal"}`));
  const h2 = u(Object.values(a).flatMap(r => r.h2s || [])).sort((x, y) => x - y).map(num);
  const at390 = Object.entries(a).filter(([k]) => k.endsWith("@390"));
  const c40 = at390.flatMap(([k, r]) => r.targets.filter(t => !t.inline && !t.off && t.th < 40).map(t => `${k} ${t.el} ${t.th}`));
  const b44 = at390.flatMap(([k, r]) => r.targets.filter(t => t.bf && !t.off && t.th < (t.ask ? 48 : 44)).map(t => `${k} ${t.el} ${t.th}${t.ask ? " (ask: 48)" : ""}`));
  c40.forEach(x => note("controls under40 at 390", x));
  b44.forEach(x => note("buttons and fields under44 at 390", x));
  const userKeys = Object.keys(a).filter(k => /^(home|tools|search)@/.test(k));
  const sum = f => userKeys.reduce((n, k) => n + (a[k][f] || 0), 0);
  userKeys.forEach(k => { if (a[k].notMon) note("not-monitored", `${k} ${a[k].notMon}`); if (a[k].gids) note("group IDs", `${k} ${a[k].gids}`); });
  const radii = u(Object.values(a).flatMap(r => r.radiiNoMarks || []));
  const gaps = get("home@1440", "sectionGaps") || [];
  const b = a["home@1440"].body;
  const pct = typeTexts.length ? Math.round(typeTexts.filter(t => t.fs < 14).length / typeTexts.length * 100) : 0;
  const parts = [
    `sizes {${sz.join(",")}}`, `under12 ${under12.length}`, `body ${num(b.fs)}/${num(parseFloat(b.lh))}`,
    `line pairs off-ramp ${offRamp.length}`, `h2 {${h2.join(",")}}`, `contrast fails ${u(crBad).length}`,
    `focus problems ${u(foc).length}`, `under24 ${u(t24).length}`, `controls under40 at 390 ${u(c40).length}`,
    `buttons and fields under44 at 390 ${u(b44).length}`, `tiles fill ${get("home@1440", "tilesFill")}%`,
    `last tool bottom at 390 ${get("home@390", "lastToolBottom")}`, `all tools item at 390 ${get("tools@390", "allToolsItem")}`,
    `card padding ${get("home@1440", "cardPadding")}`, `section gap ${gaps.length ? Math.min(...gaps) : "none"}`,
    `desktop side ${get("home@1440", "desktopSide")}`, `not-monitored ${sum("notMon")}`, `group IDs ${sum("gids")}`,
    `widgets ${get("home@1440", "phase2")}`, `radii ${radii.length}`, `under14 ${pct}%`,
  ];
  console.log("polish: " + parts.join("; "));
  if (WHY) {
    console.log(`  section gaps at 1440: ${gaps.join(", ")}; radii: ${radii.join(", ")}`);
    u(crBad).forEach(x => note("contrast fails", x)); u(foc).forEach(x => note("focus problems", x)); u(t24).forEach(x => note("under24", x));
    for (const [n, list] of Object.entries(why)) {
      const l = u(list);
      console.log(`  ${n}: ${l.length}`);
      for (const x of l.slice(0, 40)) console.log(`    ${x}`);
      if (l.length > 40) console.log(`    (+${l.length - 40} more)`);
    }
  }
} else if (fileArg) {
  console.log(JSON.stringify(out, null, 1));
} else {
  writeFileSync(new URL("./summary.json", import.meta.url), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
