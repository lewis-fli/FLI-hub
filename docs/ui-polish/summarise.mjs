// Summarises docs/ui-polish/audit.json into the measured gap figures used on the proposal page.
import { readFileSync, writeFileSync } from "node:fs";
const a = JSON.parse(readFileSync(new URL("./audit.json", import.meta.url), "utf8"));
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
writeFileSync(new URL("./summary.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
