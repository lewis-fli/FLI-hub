"""Read-only UI quality audit of the FLI Hub screens (2026-12-03, for the polish proposal).

Serves the hub with demo/serve-demo.mjs (placeholder links, demo user "Alex Morgan" sent as a sign-in header;
hub code unchanged), visits every view at 1440 and 390 px, and measures: type sizes and line heights, text
contrast (WCAG 2.2 1.4.3), boundary contrast of inputs and cards (1.4.11), pointer target sizes (2.5.8 and the
Apple, Fluent and Material sizes), spacing values against a 4 px grid, focus indicators (2.4.7, 2.4.13), and
heading hierarchy. Writes docs/ui-polish/audit.json and "before" screenshots to docs/ui-polish/before/.
Logs a MEDIUM queue row; waits while an EXCLUSIVE lock is held (Lewis's interim rule: no .hw-lock written).
Run with a Python that has Playwright, e.g. the narrated-demo-video venv.
"""
import base64
import json
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, r"C:\Users\LewisCox\dev\claude-config-monitor\scripts")
import hw_lock  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

hw_lock.PROJECT = "FLI platform"
WHAT = "FLI Hub UI quality audit: measurements + before screenshots (headless Chromium, demo server, free port)"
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
      inactive: !!e.closest('[disabled],[aria-disabled="true"]')}); }
  // targets
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[tabindex]:not([tabindex="-1"]),summary';
  const targets = [...document.querySelectorAll(sel)].filter(vis).map(e => { const r = e.getBoundingClientRect();
    const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && !!e.closest('p,li');
    return {el: name(e), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, inline}; });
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
  const shadows = [...new Set([...document.querySelectorAll('body *')].filter(vis).map(e => getComputedStyle(e).boxShadow).filter(r => r !== 'none'))];
  const colours = [...new Set(texts.map(t => t.el && 1) )];
  return {texts, targets, spacing, off, bounds, hs, body: {fs: parseFloat(body.fontSize), lh: body.lineHeight, family: body.fontFamily},
    contentWidth: main ? Math.round(main.getBoundingClientRect().width) : null, radii, shadows: shadows.length,
    scrollH: document.documentElement.scrollHeight, vw: innerWidth};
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
    out_dir = HERE / "before"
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
        row = hw_lock.add_queue_row(hw_lock.DOC_PATH, "fli-hub-ui-audit", "~6 min", cls="MEDIUM", what=WHAT)
        print("QUEUE-ROW", row, flush=True)
        wait_exclusive()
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
                        pg.screenshot(path=str(out_dir / f"{vid}-{w}.png"), full_page=(w > 600))
                        ctx.close()
                        print("measured", vid, w, flush=True)
            finally:
                b.close()
        (HERE / "audit.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
        print("AUDIT", HERE / "audit.json", flush=True)
    finally:
        srv.terminate()
        if row is not None:
            hw_lock.close_queue_row(hw_lock.DOC_PATH, row, "fli-hub-ui-audit", "DONE, no lock (interim rule), LEFTOVERS 0", what=WHAT)


if __name__ == "__main__":
    main()
