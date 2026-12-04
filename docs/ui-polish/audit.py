"""Read-only UI quality audit of the FLI Hub screens (2026-12-03, for the polish proposal).

Serves the hub with demo/serve-demo.mjs (placeholder links, demo user "Alex Morgan" sent as a sign-in header;
hub code unchanged), visits every view at 1440 and 390 px, and measures: type sizes and line heights, text
contrast (WCAG 2.2 1.4.3), boundary contrast of inputs and cards (1.4.11), pointer target sizes (2.5.8 and the
Apple, Fluent and Material sizes), spacing values against a 4 px grid, focus indicators (2.4.7, 2.4.13), and
heading hierarchy. Logs a MEDIUM queue row and waits while an EXCLUSIVE lock is held, unless --booked-row says
the caller holds the row (Lewis's interim rule: no .hw-lock written). Run with a Python that has Playwright,
e.g. the narrated-demo-video venv or the system Python.

  python -I docs/ui-polish/audit.py --label <name> [--booked-row <n>]

--booked-row: the caller already holds HW-BOOKING row <n> and has checked the lock (gate runs, decision D2), so
the audit neither imports hw_lock nor writes the booking file; it then needs nothing outside the repo except a
Python with Playwright (the system Python that runs scripts/ui_check.py will do).

writes screenshots to docs/ui-polish/<name>/ and data to docs/ui-polish/audit-<name>.json (plan-ui-polish 12.2).
The label "before" is refused: the committed before/ folder and audit.json (commit fb3cbcf) are never overwritten.
Since 12.2 it also records what the polish line needs (see summarise.mjs --line): text flags for SVG glyphs and
tool marks (excluded from type counts, F7) and for single-line controls; every h2 size in main; target boxes with
the label box of a wrapped input and an off-screen flag; not-monitored and access-group-ID text counts; Phase 2
cards; tool-mark-free radii; and the layout figures (tiles fill, section gap, card padding, side padding, last
home tool bottom, tallest All tools item).
"""
import argparse
import base64
import json
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
from playwright.sync_api import sync_playwright  # noqa: E402

hw_lock = None  # imported in main() unless --booked-row says the caller holds the row
WHAT = "FLI Hub UI quality audit: measurements + screenshots (headless Chromium, demo server, free port)"
USER_ROLES = ["Hub.PipeLearn.User", "Hub.RapidCGA.User", "Hub.RotateCoordinates.User", "Hub.RapidSCCScan.User"]


def principal(roles):
    return base64.b64encode(json.dumps({"auth_typ": "aad", "name_typ": "name", "role_typ": "roles",
        "claims": [{"typ": "name", "val": "Alex Morgan"}] + [{"typ": "roles", "val": r} for r in roles]}).encode()).decode()


VIEWS = [("home", "#home", USER_ROLES), ("tools", "#tools", USER_ROLES), ("search", "#search/rapid", USER_ROLES),
         ("admin", "#admin", USER_ROLES + ["Hub.Admin"])]
WIDTHS = [1440, 390]

MEASURE = r"""() => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]'); };
  const rgb = c => { const m = (c || '').match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bgOf = e => { for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n);
      if (s.backgroundImage && s.backgroundImage !== 'none' && !/^url\(/.test(s.backgroundImage) && /gradient/.test(s.backgroundImage)) return null;
      const c = rgb(s.backgroundColor); if (c && (c.length < 4 || c[3] > 0.95)) return c.slice(0, 3); }
    return [255, 255, 255]; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '')) +
    ' "' + ((e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 28)) + '"';
  // text
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) { const t = walker.currentNode; if (!t.textContent.trim()) continue; const e = t.parentElement;
    if (!e || seen.has(e) || !vis(e) || e.closest('.sr,.skip,[aria-hidden="true"] .sr')) continue; seen.add(e);
    const s = getComputedStyle(e); if (s.position === 'absolute' && s.clip && s.clip !== 'auto') continue;
    const fs = parseFloat(s.fontSize), lh = s.lineHeight === 'normal' ? null : parseFloat(s.lineHeight), fw = Number(s.fontWeight) || 400;
    const bg = bgOf(e), fg = rgb(s.color); const op = parseFloat(s.opacity);
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const cr = bg && fg ? Math.round(ratio(fg.slice(0, 3), bg) * 100) / 100 : null;
    texts.push({el: name(e), fs, lh, fw, cr, large, need: large ? 3 : 4.5, family: s.fontFamily.split(',')[0].replace(/"/g, ''),
      inactive: !!e.closest('[disabled],[aria-disabled="true"]'),
      ex: !!e.closest('svg,.mk,.fli-bar-mark'), ctl: !!e.closest('button,select,input,textarea,option')}); }
  // text counts (12.2): "not monitored" and access-group IDs, per visible text node
  let notMon = 0, gids = 0;
  const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w2.nextNode()) { const t = w2.currentNode, e = t.parentElement;
    if (!e || !vis(e) || e.closest('.sr')) continue;
    if (/not monitored/i.test(t.textContent)) notMon++;
    gids += (t.textContent.match(/\bHub\.[A-Za-z]+\.User\b/g) || []).length; }
  // targets
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[tabindex]:not([tabindex="-1"]),summary';
  const targets = [...document.querySelectorAll(sel)].filter(vis).map(e => { const r = e.getBoundingClientRect();
    const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && !!e.closest('p,li');
    const lab = /INPUT|SELECT|TEXTAREA/.test(e.tagName) ? e.closest('label') : null;  // wrapped input: target is the label box
    const lr = lab ? lab.getBoundingClientRect() : null;
    const off = r.bottom <= 0 || r.right <= 0 || r.left >= innerWidth;  // skip link, closed drawer
    const bf = e.matches('.btn,input,select,textarea');
    const ask = e.id === 'askInput' || !!e.closest('#askForm') && e.matches('button[type=submit]');
    return {el: name(e), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, inline,
      th: Math.round((lr ? lr.height : r.height) * 10) / 10, off, bf, ask}; });
  // spacing
  const props = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap'];
  const spacing = {}; const off = {};
  [...document.querySelectorAll('body *')].filter(vis).forEach(e => { const s = getComputedStyle(e);
    props.forEach(p => { const v = parseFloat(s[p]); if (!v || isNaN(v) || v < 0) return; const k = Math.round(v * 100) / 100;
      spacing[k] = (spacing[k] || 0) + 1; if (Math.abs(k / 4 - Math.round(k / 4)) > 0.01) { off[k] = off[k] || name(e) + ' ' + p; } }); });
  // boundaries (1.4.11): inputs, selects, checkboxes, cards
  const bounds = [...document.querySelectorAll('input:not([type=hidden]),select,textarea,.card,.tile')].filter(vis).slice(0, 300).map(e => {
    const s = getComputedStyle(e); const bw = parseFloat(s.borderTopWidth); const bc = rgb(s.borderTopColor);
    const outer = bgOf(e.parentElement || e); const own = rgb(s.backgroundColor);
    const fill = own && own[3] !== 0 ? own.slice(0, 3) : outer;
    return {el: name(e), kind: /INPUT|SELECT|TEXTAREA/.test(e.tagName) ? 'control' : 'container', bw,
      border: bw && bc ? Math.round(ratio(bc.slice(0, 3), outer) * 100) / 100 : null,
      fill: outer && fill ? Math.round(ratio(fill, outer) * 100) / 100 : null,
      radius: parseFloat(s.borderTopLeftRadius), shadow: s.boxShadow !== 'none'}; });
  // hierarchy and density
  const hs = {}; ['h1', 'h2', 'h3'].forEach(h => { const e = [...document.querySelectorAll(h)].find(vis);
    if (e) { const s = getComputedStyle(e); hs[h] = {fs: parseFloat(s.fontSize), fw: Number(s.fontWeight), lh: parseFloat(s.lineHeight) || null}; } });
  const body = getComputedStyle(document.body);
  const main = document.querySelector('main .view:not([hidden]) .wrap') || document.querySelector('main');
  const radii = [...new Set([...document.querySelectorAll('body *')].filter(vis).map(e => getComputedStyle(e).borderTopLeftRadius).filter(r => r !== '0px'))];
  const radiiNoMarks = [...new Set([...document.querySelectorAll('body *')].filter(vis).filter(e => !e.closest('.mk,.fli-bar-mark'))
    .map(e => getComputedStyle(e).borderTopLeftRadius).filter(r => r !== '0px'))];
  const shadows = [...new Set([...document.querySelectorAll('body *')].filter(vis).map(e => getComputedStyle(e).boxShadow).filter(r => r !== 'none'))];
  // 12.2 layout figures
  const m = document.querySelector('main');
  const h2s = [...new Set([...(m ? m.querySelectorAll('h2') : [])].filter(vis).map(e => parseFloat(getComputedStyle(e).fontSize)))].sort((a, b) => a - b);
  const wrap = document.querySelector('main .view:not([hidden]) .wrap');
  const ws = wrap ? getComputedStyle(wrap) : null;
  const tiles = [...document.querySelectorAll('#toolGroups .tile')].filter(vis);
  const home = !!document.querySelector('#view-home:not([hidden])');
  let tilesFill = null, sectionGaps = null, cardPadding = null, lastToolBottom = null;
  if (home && wrap && tiles.length) {
    const cw = wrap.clientWidth - parseFloat(ws.paddingLeft) - parseFloat(ws.paddingRight);
    const iv = tiles.map(t => { const r = t.getBoundingClientRect(); return [r.left, r.right]; }).sort((a, b) => a[0] - b[0]);
    let u = 0, cur = null;
    for (const [l, r] of iv) { if (!cur || l > cur[1]) { if (cur) u += cur[1] - cur[0]; cur = [l, r]; } else cur[1] = Math.max(cur[1], r); }
    if (cur) u += cur[1] - cur[0];
    tilesFill = Math.round(u / cw * 100);
    const ts = getComputedStyle(tiles[0]);
    const pads = [ts.paddingTop, ts.paddingRight, ts.paddingBottom, ts.paddingLeft].map(parseFloat);
    cardPadding = pads.every(p => p === pads[0]) ? String(pads[0]) : pads.join('/');
    lastToolBottom = Math.round(tiles[tiles.length - 1].getBoundingClientRect().bottom + scrollY);
    // Section gap: visible children of the home .wrap; a heading, a lede or a short title row (first child a
    // heading, at most 64 px tall) joins the block after it, so the page header joins the first block. The
    // figure is the smallest vertical gap between consecutive blocks (all gaps kept in sectionGaps).
    const kids = [...wrap.children].filter(vis).filter(e => !e.classList.contains('sr'));
    const isHead = e => /^H[1-6]$/.test(e.tagName) || e.classList.contains('lede') ||
      (e.firstElementChild && /^H[1-6]$/.test(e.firstElementChild.tagName) && e.getBoundingClientRect().height <= 64 && !e.classList.contains('card'));
    const groups = []; let pend = [];
    for (const k of kids) { pend.push(k); if (!isHead(k)) { groups.push(pend); pend = []; } }
    if (pend.length && groups.length) groups[groups.length - 1].push(...pend);
    sectionGaps = [];
    for (let i = 1; i < groups.length; i++) {
      const prevBottom = Math.max(...groups[i - 1].map(e => e.getBoundingClientRect().bottom));
      sectionGaps.push(Math.round(groups[i][0].getBoundingClientRect().top - prevBottom));
    }
  }
  const items = [...document.querySelectorAll('#catGrid .tc')].filter(vis);
  const allToolsItem = items.length ? Math.round(Math.max(...items.map(e => e.getBoundingClientRect().height))) : null;
  const phase2 = [...document.querySelectorAll('.card')].filter(vis).filter(e => /Coming in Phase 2/.test(e.innerText)).length;
  return {texts, targets, spacing, off, bounds, hs, body: {fs: parseFloat(body.fontSize), lh: body.lineHeight, family: body.fontFamily},
    contentWidth: main ? Math.round(main.getBoundingClientRect().width) : null, radii, shadows: shadows.length,
    scrollH: document.documentElement.scrollHeight, vw: innerWidth,
    radiiNoMarks, h2s, notMon, gids, phase2, tilesFill, sectionGaps, cardPadding, lastToolBottom, allToolsItem,
    desktopSide: ws ? parseFloat(ws.paddingLeft) : null};
}"""

FOCUS = r"""() => {
  const e = document.activeElement; if (!e || e === document.body) return null;
  const s = getComputedStyle(e); const r = e.getBoundingClientRect();
  const rgb = c => { const m = (c || '').match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  let bg = [255, 255, 255]; for (let n = e.parentElement; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor);
    if (c && (c.length < 4 || c[3] > 0.95)) { bg = c.slice(0, 3); break; } }
  const ow = s.outlineStyle !== 'none' ? parseFloat(s.outlineWidth) : 0; const oc = rgb(s.outlineColor);
  const ring = /\d+px \d+px 0px \d+px|0px 0px 0px \d+px/.test(s.boxShadow);
  return {el: (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + [...e.classList].slice(0, 2).join('.')) + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24) + '"',
    ow, offset: parseFloat(s.outlineOffset) || 0, cr: ow && oc ? Math.round(ratio(oc.slice(0, 3), bg) * 100) / 100 : null, ring, w: Math.round(r.width), h: Math.round(r.height)};
}"""


def wait_exclusive():
    for _ in range(120):
        held = hw_lock.read_lock(hw_lock.LOCK_PATH)
        if not held or hw_lock.lock_class(held) != "EXCLUSIVE":
            return
        print("WAIT EXCLUSIVE", hw_lock.lock_end(held), flush=True)
        time.sleep(30)
    raise SystemExit("STOP: EXCLUSIVE lock held for an hour")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", required=True, help="output name: screenshots in <label>/, data in audit-<label>.json")
    ap.add_argument("--booked-row", type=int, help="caller holds this HW-BOOKING row: no hw_lock import, no booking writes")
    args = ap.parse_args()
    label = args.label
    if args.booked_row is None:
        global hw_lock
        sys.path.insert(0, r"C:\Users\LewisCox\dev\claude-config-monitor\scripts")
        import hw_lock as _hw  # noqa: E402
        _hw.PROJECT = "FLI platform"
        hw_lock = _hw
    if label == "before" or not re.fullmatch(r"[a-z][a-z0-9-]*", label):
        raise SystemExit(f"STOP: label {label!r} refused (before/ and audit.json from fb3cbcf are kept; use e.g. before2, after)")
    what = f"{WHAT} [{label}]"
    out_dir = HERE / label
    out_dir.mkdir(exist_ok=True)
    log = HERE / "server.log"
    srv = subprocess.Popen(["node", str(REPO / "demo" / "serve-demo.mjs"), "0"], cwd=REPO, stdout=open(log, "w"), stderr=subprocess.STDOUT)
    row = None
    res = {}
    try:
        for _ in range(50):
            m = re.search(r"listening on (\d+)", log.read_text())
            if m:
                break
            time.sleep(0.2)
        base = f"http://127.0.0.1:{m.group(1)}"
        if args.booked_row is None:
            row = hw_lock.add_queue_row(hw_lock.DOC_PATH, "fli-hub-ui-audit", "~6 min", cls="MEDIUM", what=what)
            print("QUEUE-ROW", row, flush=True)
            wait_exclusive()
        else:
            print("QUEUE-ROW", args.booked_row, "(held by the caller)", flush=True)
        with sync_playwright() as p:
            b = p.chromium.launch()
            try:
                for vid, hsh, roles in VIEWS:
                    for w in WIDTHS:
                        ctx = b.new_context(viewport={"width": w, "height": 900 if w > 600 else 844},
                                            extra_http_headers={"x-ms-client-principal": principal(roles)})
                        pg = ctx.new_page()
                        pg.goto(base + "/" + hsh)
                        pg.wait_for_selector("html[data-loaded='tools']", timeout=15000)
                        pg.wait_for_timeout(600)
                        r = pg.evaluate(MEASURE)
                        foc = []
                        pg.mouse.click(1, 1)
                        for _ in range(45):
                            pg.keyboard.press("Tab")
                            f = pg.evaluate(FOCUS)
                            if f and (not foc or f["el"] != foc[-1]["el"]):
                                foc.append(f)
                        r["focus"] = foc
                        res[f"{vid}@{w}"] = r
                        pg.evaluate("document.activeElement && document.activeElement.blur()")
                        pg.mouse.move(0, 0)
                        # The Tab loop scrolls the page; back to the top so the sticky bar sits at the top of the shot.
                        pg.evaluate("window.scrollTo(0, 0)")
                        pg.wait_for_timeout(100)
                        pg.screenshot(path=str(out_dir / f"{vid}-{w}.png"), full_page=(w > 600))
                        ctx.close()
                        print("measured", vid, w, flush=True)
            finally:
                b.close()
        out = HERE / f"audit-{label}.json"
        out.write_text(json.dumps(res, indent=1), encoding="utf-8")
        print("AUDIT", out, flush=True)
        status = "DONE"
    finally:
        srv.terminate()
        if row is not None:
            note = "DONE, no lock (interim rule), LEFTOVERS 0" if "status" in locals() else "STOPPED (error), no lock"
            hw_lock.close_queue_row(hw_lock.DOC_PATH, row, "fli-hub-ui-audit", note, what=what)


if __name__ == "__main__":
    main()
