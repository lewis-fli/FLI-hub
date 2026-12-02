"""FLI Hub UI checks (plan steps 4 and 5).

    python -I scripts/ui_check.py --principal Hub.PipeLearn.User
    python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User
    python -I scripts/ui_check.py --a11y

Starts `node src/server.mjs` on a free port with HUB_DEV_PRINCIPAL set, drives headless Chromium with the
installed Python Playwright, then stops the server. Prints ONE result line (the plan's EXPECT format); every
failure's detail goes to test-output/ui_check.log and server output to test-output/server.log.

Expectations come from registry/tools.json and the principal's roles, not from the API, so a server bug
cannot hide a UI bug or the other way round. Any request that leaves 127.0.0.1 is a failure.

Book the laptop first (C:/Users/LewisCox/dev/HW-BOOKING.md); this script does not take the lock itself.
"""
import argparse
import json
import os
import socket
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "test-output"
LOG = OUT / "ui_check.log"
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
A11Y_PRINCIPAL = "Hub.Admin,Hub.PipeLearn.User,Hub.RapidCGA.User,Hub.RotateCoordinates.User"
A11Y_VIEWS = [("home", "#home"), ("tools", "#tools"), ("search", "#search/rapid"), ("admin", "#admin")]
A11Y_WIDTHS = [390, 1280]
TIMEOUT_MS = 15000


def log(msg):
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg.rstrip() + "\n")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def encode_uri_component(text):
    return urllib.parse.quote(text, safe="-_.!~*'()")


def fmt_date(ymd):
    y, m, d = ymd.split("-")
    return f"{int(d)} {MONTHS[int(m) - 1]} {y}"


def ver(v):
    return v if v.lower().startswith("v") else "v" + v


class Server:
    def __init__(self, principal):
        self.port = free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        env = {k: v for k, v in os.environ.items() if not k.startswith("WEBSITE_")}
        env.update(PORT=str(self.port), HUB_DEV_PRINCIPAL=principal)
        OUT.mkdir(exist_ok=True)
        self.logf = (OUT / "server.log").open("a", encoding="utf-8")
        self.logf.write(f"\n=== {datetime.now().isoformat(timespec='seconds')} port {self.port} principal {principal}\n")
        self.logf.flush()
        self.proc = subprocess.Popen(["node", "src/server.mjs"], cwd=ROOT, env=env,
                                     stdout=self.logf, stderr=subprocess.STDOUT)
        deadline = time.time() + 15
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError(f"server exited with code {self.proc.returncode}; see test-output/server.log")
            try:
                with urllib.request.urlopen(self.base + "/healthz", timeout=1) as r:
                    if r.status == 200:
                        return
            except OSError:
                time.sleep(0.2)
        self.stop()
        raise RuntimeError("server did not answer /healthz within 15 s")

    def stop(self):
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=5)
        self.logf.close()


class Run:
    """Collects failures; each check returns its token, or a FAIL token, for the result line."""

    def __init__(self):
        self.failures = 0

    def fail(self, token, detail):
        self.failures += 1
        log(f"FAIL [{token}] {detail}")
        return f"{token} FAIL"


def new_page(browser, base, width, external, console):
    ctx = browser.new_context(viewport={"width": width, "height": 900})
    # Ask opens a new tab; record the URL instead of leaving 127.0.0.1.
    ctx.add_init_script("window.__opened=[];window.open=function(u){window.__opened.push(String(u));return null;};")

    def router(route):
        if route.request.url.startswith(base):
            route.continue_()
        else:
            external.append(route.request.url)
            route.abort()

    ctx.route("**/*", router)
    page = ctx.new_page()
    page.on("console", lambda m: console.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    return ctx, page


def load(page, base, hash_, admin_rows=0):
    page.goto(base + "/" + hash_)
    page.wait_for_selector("html[data-loaded='tools']", timeout=TIMEOUT_MS)
    page.wait_for_selector("html[data-health='loaded']", timeout=TIMEOUT_MS)
    page.wait_for_selector("html[data-announcements='loaded']", timeout=TIMEOUT_MS)
    if admin_rows:
        page.wait_for_function(f"document.querySelectorAll('#regBody tr').length >= {admin_rows}", timeout=TIMEOUT_MS)


# ---------------------------------------------------------------- --principal
def principal_checks(principal):
    roles = [r.strip() for r in principal.split(",") if r.strip()]
    registry = json.loads((ROOT / "registry" / "tools.json").read_text(encoding="utf-8"))
    by_id = {t["id"]: t for t in registry}
    expect_avail = {t["id"] for t in registry if t["role"] in roles}
    is_admin = "Hub.Admin" in roles
    run, tokens, external, console = Run(), [], [], []
    log(f"\n=== {datetime.now().isoformat(timespec='seconds')} --principal {principal}")

    srv = Server(principal)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx, page = new_page(browser, srv.base, 1280, external, console)
            load(page, srv.base, "#home")
            health = page.request.get(srv.base + "/api/health").json()["health"]
            me = page.request.get(srv.base + "/api/me").json()

            # tokens is filled in place, so a crash mid-run still logs what was decided before it
            try:
                if is_admin:
                    admin_tokens(run, page, srv, registry, by_id, tokens)
                else:
                    user_tokens(run, page, ctx, srv, registry, by_id, expect_avail, health, me, tokens)
            finally:
                log("tokens so far: " + "; ".join(tokens))
            ctx.close()
            browser.close()
    finally:
        srv.stop()

    if external:
        run.fail("external requests", f"{len(external)}: {external[:5]}")
    if console:
        run.fail("console errors", "; ".join(console[:5]))
    return "; ".join(tokens) + f"; {run.failures} failures"


def user_tokens(run, page, ctx, srv, registry, by_id, expect_avail, health, me, t):
    # 1. available tiles on home == tools whose role the principal holds
    shown = set(page.eval_on_selector_all("#toolGroups .tile", "els => els.map(e => e.dataset.tool)"))
    tok = ",".join(sorted(expect_avail)) + " available" if expect_avail else "none available"
    t.append(tok if shown == expect_avail else run.fail(tok, f"home tiles {sorted(shown)} != expected {sorted(expect_avail)}"))

    # 2. every other tool greyed, with a mailto: request-access link to its ownerContact
    page.goto(srv.base + "/#tools")
    page.wait_for_selector("#catGrid .tc")
    cards = page.eval_on_selector_all("#catGrid .tc", """els => els.map(e => ({id: e.dataset.tool,
        locked: e.classList.contains('locked'), avail: e.dataset.available,
        req: [...e.querySelectorAll('a[data-request]')].map(a => ({href: a.getAttribute('href'), text: a.textContent.trim()}))}))""")
    greyed, bad = 0, []
    for c in cards:
        want_avail = c["id"] in expect_avail
        if want_avail:
            if c["locked"] or c["req"]:
                bad.append(f"{c['id']} available but greyed or has request link")
            continue
        contact = by_id[c["id"]]["ownerContact"]
        ok = (c["locked"] and len(c["req"]) == 1 and c["req"][0]["href"].startswith("mailto:" + contact + "?")
              and c["req"][0]["text"] == "Request access (email owner)")
        greyed += ok
        if not ok:
            bad.append(f"{c['id']}: {c}")
    n_expected = len(registry) - len(expect_avail)
    tok = f"{n_expected} greyed with mailto request-access"
    if len(cards) != len(registry):
        bad.append(f"{len(cards)} cards for {len(registry)} registry entries")
    t.append(tok if greyed == n_expected and not bad else run.fail(tok, "; ".join(bad) or f"greyed {greyed}"))

    # 3. admin hidden: no nav entry, #admin shows only the refusal, API refuses
    page.goto(srv.base + "/#admin")
    page.wait_for_selector("#view-admin:not([hidden])")
    nav_visible = page.is_visible("#adminNav")
    body_visible = page.is_visible("#adminBody")
    denied_visible = page.is_visible("#adminDenied")
    rows = page.locator("#regBody tr").count()
    api = page.request.get(srv.base + "/api/registry-report").status
    ok = not nav_visible and not body_visible and denied_visible and rows == 0 and api == 403
    t.append("admin hidden" if ok else run.fail("admin hidden", f"nav {nav_visible} body {body_visible} denied {denied_visible} rows {rows} api {api}"))

    # 4. platform bar
    page.goto(srv.base + "/#home")
    page.wait_for_selector("html[data-loaded='tools']")
    probs = bar_problems(page, me, expect_avail)
    t.append("bar ok" if not probs else run.fail("bar ok", "; ".join(probs)))

    # 5. bar.js served standalone, and works on a page that is not the hub
    r = page.request.get(srv.base + "/bar.js")
    probs = []
    if r.status != 200 or "javascript" not in r.headers.get("content-type", "") or "data-fli-bar" not in r.text():
        probs.append(f"/bar.js status {r.status} type {r.headers.get('content-type')}")
    demo = ctx.new_page()
    demo.goto(srv.base + "/bar-demo.html")
    try:
        demo.wait_for_selector("[data-fli-bar]", timeout=TIMEOUT_MS)
        demo.wait_for_function("document.querySelector('.fli-bar-avatar').textContent !== '?'", timeout=TIMEOUT_MS)
        bar_box = demo.locator("[data-fli-bar]").bounding_box()
        head_box = demo.locator(".tool-head").bounding_box()
        if not (bar_box["y"] == 0 and bar_box["y"] + bar_box["height"] <= head_box["y"] + 0.5):
            probs.append(f"bar not above tool header: bar {bar_box} head {head_box}")
        if demo.locator(".tool-head nav a").count() != 3:
            probs.append("tool's own nav missing under the bar")
    except Exception as e:  # noqa: BLE001 - report, don't crash
        probs.append(f"bar-demo: {e}")
    demo.close()
    t.append("bar.js served" if not probs else run.fail("bar.js served", "; ".join(probs)))

    # 6. Ctrl+K opens search (view shown, box focused) and registry search finds a tool
    page.goto(srv.base + "/#home")
    page.wait_for_selector("html[data-loaded='tools']")
    page.locator("#h-home").click()  # every view has its own h1; target the visible home one
    page.keyboard.press("Control+K")
    probs = []
    try:
        page.wait_for_selector("#view-search:not([hidden])", timeout=3000)
    except Exception:  # noqa: BLE001
        probs.append("search view not shown")
    if page.evaluate("document.activeElement && document.activeElement.id") != "searchInput":
        probs.append("search box not focused")
    target = sorted(expect_avail)[0] if expect_avail else registry[0]["id"]
    page.keyboard.type(by_id[target]["name"])
    hits = page.eval_on_selector_all("#searchResults .ritem", "els => els.map(e => e.dataset.tool)")
    if target not in hits:
        probs.append(f"search for {by_id[target]['name']!r} found {hits}")
    t.append("ctrl-k opens search" if not probs else run.fail("ctrl-k opens search", "; ".join(probs)))

    # 7. announcements from content/announcements.md via the API
    page.goto(srv.base + "/#home")
    page.wait_for_selector("html[data-announcements='loaded']")
    items = page.request.get(srv.base + "/api/announcements").json()["items"]
    shown = page.eval_on_selector_all("#annList .title", "els => els.map(e => e.textContent)")
    ok = items and shown == [i["title"] for i in items] and page.is_visible("#annCard")
    t.append("announcements shown" if ok else run.fail("announcements shown", f"api {len(items)} items, shown {shown}"))

    # 8-10. Ask box
    rag = next((x for x in registry if x["launch"]["type"] == "rag-ask"), None)
    ml = page.evaluate("(() => { const e = document.getElementById('askInput'); return e ? [e.getAttribute('maxlength'), e.maxLength] : null; })()")
    t.append("ask maxlength 1000" if ml == ["1000", 1000] else run.fail("ask maxlength 1000", f"maxlength {ml}"))
    warn = page.locator("#askWarn")
    ok = warn.is_visible() and "asks straight away" in warn.inner_text().lower()
    t.append("ask warning shown" if ok else run.fail("ask warning shown", f"visible {warn.is_visible()}"))
    text = 'Hydrogen & crack growth? 100% "rate" / é #1'
    want = rag["launch"]["url"] + ("&" if "?" in rag["launch"]["url"] else "?") + "q=" + encode_uri_component(text)
    page.fill("#askInput", text)
    page.click("#askForm button[type=submit]")
    opened = page.evaluate("window.__opened")
    t.append("ask href ok" if opened and opened[-1] == want else run.fail("ask href ok", f"opened {opened} want {want}"))

    # 11. tools with no health source show registry status + "not monitored"
    probs = []
    for where in ("#home", "#tools"):
        page.goto(srv.base + "/" + where)
        page.wait_for_selector("html[data-health='loaded']")
        sel = "#toolGroups .tile" if where == "#home" else "#catGrid .tc"
        for item in page.eval_on_selector_all(sel, """els => els.map(e => { const s = e.querySelector('[data-status]');
                return {id: e.dataset.tool, status: s && s.dataset.status, text: s ? s.innerText : ''}; })"""):
            tool, h = by_id[item["id"]], health.get(item["id"], {})
            if tool["launch"]["type"] == "desktop":
                good = item["status"] == "desktop" and "not monitored" not in item["text"]
            elif h.get("state") == "unmonitored":
                label = {"live": "Live", "pilot": "Pilot", "prototype": "Prototype", "retired": "Retired"}[tool["status"]]
                good = item["status"] == "unmonitored" and "not monitored" in item["text"] and label in item["text"]
            else:
                good = item["status"] == h.get("state") and "not monitored" not in item["text"]
            if not good:
                probs.append(f"{where} {item}")
    t.append("not-monitored label ok" if not probs else run.fail("not-monitored label ok", "; ".join(probs[:6])))
    return t


def bar_problems(page, me, expect_avail):
    probs = []
    bars = page.locator("[data-fli-bar]")
    if bars.count() != 1:
        return [f"{bars.count()} bars"]
    box = bars.bounding_box()
    if box["y"] != 0 or not (44 <= box["height"] <= 60):
        probs.append(f"bar box {box}")
    brand = page.locator(".fli-bar-brand")
    btext = brand.inner_text().replace("\n", " ")
    if not all(w in btext for w in ("FRONTLINE", "INTEGRITY", "Hub")) or not brand.get_attribute("href").endswith("#home"):
        probs.append(f"brand {btext!r} {brand.get_attribute('href')}")
    if not page.is_visible("#fli-bar-q"):
        probs.append("search box hidden at 1280")
    if not page.locator(".fli-bar-bell").is_disabled():
        probs.append("bell should be inactive in Phase 1")
    initials = "".join(w[0] for w in me["name"].split()[:1] + me["name"].split()[1:][-1:]).upper()
    if page.locator(".fli-bar-avatar").inner_text().strip() != initials:
        probs.append(f"avatar {page.locator('.fli-bar-avatar').inner_text()!r} != {initials!r}")
    page.click(".fli-bar-appsbtn")
    links = page.locator("#fli-bar-apps a").count()
    if not page.is_visible("#fli-bar-apps") or links != len(expect_avail) + 1:
        probs.append(f"app switcher shows {links} links, want {len(expect_avail) + 1}")
    page.keyboard.press("Escape")
    page.click(".fli-bar-avatar")
    if me["name"] not in page.locator("#fli-bar-user").inner_text():
        probs.append("user menu missing name")
    page.keyboard.press("Escape")
    return probs


def admin_tokens(run, page, srv, registry, by_id, t):
    ok = page.is_visible("#adminNav") and page.locator(".nav a[href='#admin']").count() == 1
    page.goto(srv.base + "/#admin")
    try:
        page.wait_for_function(f"document.querySelectorAll('#regBody tr').length >= {len(registry)}", timeout=TIMEOUT_MS)
    except Exception:  # noqa: BLE001
        ok = False
    ok = ok and page.is_visible("#adminBody") and not page.is_visible("#adminDenied")
    t.append("admin visible" if ok else run.fail("admin visible", "nav or admin body not visible"))

    rep = page.request.get(srv.base + "/api/registry-report").json()
    probs = []
    if page.inner_text("#admEntries").strip() != str(rep["entries"]):
        probs.append(f"entries {page.inner_text('#admEntries')} != {rep['entries']}")
    schema = page.inner_text("#admSchema").strip()
    if rep["schema"]["ok"] and schema != "Valid":
        probs.append(f"schema shows {schema!r}")
    if not rep["schema"]["ok"] and str(len(rep["schema"]["errors"])) not in schema:
        probs.append(f"schema shows {schema!r} for errors {rep['schema']['errors']}")
    rows = page.eval_on_selector_all("#regBody tr", "els => els.map(e => ({id: e.dataset.tool, h: e.querySelector('[data-health]').innerText}))")
    if [r["id"] for r in rows] != [x["id"] for x in registry]:
        probs.append(f"rows {[r['id'] for r in rows]}")
    names = {"live": "Live", "asleep": "Asleep", "down": "Down", "unmonitored": "not monitored"}
    for r in rows:
        src = by_id[r["id"]]["health"]["source"]
        st = rep["health"].get(r["id"], {}).get("state")
        if src not in r["h"] or names.get(st, "?") not in r["h"]:
            probs.append(f"{r['id']} health cell {r['h']!r} (source {src}, state {st})")
    t.append("health and schema shown" if not probs else run.fail("health and schema shown", "; ".join(probs[:6])))

    for tool_id, label in (("rapid-cga", None), ("rotate-coordinates", "rotate")):
        tool = by_id[tool_id]
        tok = f"cga {ver(tool['version'])} link ok" if label is None else f"{label} link ok"
        page.goto(srv.base + "/#home")
        page.wait_for_selector("html[data-loaded='tools']")
        tile = page.locator(f"#toolGroups .tile[data-tool='{tool_id}']")
        probs = []
        if tile.count() != 1:
            probs.append(f"{tile.count()} home tiles")
        else:
            if tile.get_attribute("href") != tool["launch"]["url"]:
                probs.append(f"href {tile.get_attribute('href')} != {tool['launch']['url']}")
            want = f"{ver(tool['version'])} · published {fmt_date(tool['published'])}"
            if want not in tile.inner_text():
                probs.append(f"tile text lacks {want!r}: {tile.inner_text()!r}")
        page.goto(srv.base + "/#tools")
        page.wait_for_selector("#catGrid .tc")
        dl = page.locator(f"#catGrid .tc[data-tool='{tool_id}'] .acts a")
        if dl.count() != 1 or dl.get_attribute("href") != tool["launch"]["url"] or "FLI staff only" not in dl.inner_text():
            probs.append("catalogue download link wrong")
        t.append(tok if not probs else run.fail(tok, "; ".join(probs)))
    return t


# ---------------------------------------------------------------- --a11y
CONTRAST_JS = r"""() => {
  const out = [];
  const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return {r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1}; };
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = c => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const bgOf = el => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (parseFloat(s.opacity) < 1) return {err: 'opacity ' + s.opacity + ' on ' + e.tagName};
      if (s.backgroundImage && s.backgroundImage !== 'none') return {err: 'background image on ' + e.tagName};
      const c = parse(s.backgroundColor);
      if (c && c.a > 0) {
        if (c.a < 1) return {err: 'alpha background on ' + e.tagName + '.' + e.className};
        for (let u = e.parentElement; u; u = u.parentElement)
          if (parseFloat(getComputedStyle(u).opacity) < 1) return {err: 'opacity on ancestor ' + u.tagName};
        return {c};
      }
    }
    return {c: {r: 255, g: 255, b: 255, a: 1}};
  };
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION'].includes(el.tagName)) continue;
    if (el.closest('[aria-hidden="true"]') || el.closest('svg')) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (s.visibility !== 'visible' || s.display === 'none' || r.width <= 1 || r.height <= 1) continue;
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().slice(0, 40);
    const fg = parse(s.color);
    if (!fg || fg.a < 1) { out.push({text, reason: 'text colour has alpha ' + s.color}); continue; }
    const bg = bgOf(el);
    if (bg.err) { out.push({text, reason: 'background undetermined: ' + bg.err}); continue; }
    const a = L(fg), b = L(bg.c), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const need = parseFloat(s.fontSize) >= 24 ? 3 : 4.5;
    if (ratio < need) out.push({text, reason: `ratio ${ratio.toFixed(2)} < ${need} (${s.color} on rgb(${bg.c.r},${bg.c.g},${bg.c.b}))`});
  }
  return out;
}"""

TABBABLE_JS = r"""() => {
  const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const list = [];
  document.querySelectorAll(sel).forEach((el, i) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (s.visibility !== 'visible' || r.width === 0 || r.height === 0 || el.closest('[inert]')) return;
    el.dataset.uic = String(i);
    list.push({id: String(i), label: (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 40)});
  });
  return list;
}"""

FOCUS_JS = r"""() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1;
  const shadow = s.boxShadow && s.boxShadow !== 'none';
  return {id: el.dataset.uic || null, tag: el.tagName, visible: !!(outline || shadow)};
}"""


def a11y_checks():
    registry = json.loads((ROOT / "registry" / "tools.json").read_text(encoding="utf-8"))
    run, external, done = Run(), [], 0
    log(f"\n=== {datetime.now().isoformat(timespec='seconds')} --a11y principal {A11Y_PRINCIPAL}")
    srv = Server(A11Y_PRINCIPAL)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in A11Y_WIDTHS:
                for name, hash_ in A11Y_VIEWS:
                    vw = f"{name}@{width}"
                    console = []
                    ctx, page = new_page(browser, srv.base, width, external, console)
                    try:
                        load(page, srv.base, hash_, admin_rows=len(registry) if name == "admin" else 0)
                        if name == "search":
                            page.wait_for_selector("#searchResults .ritem")
                        page.wait_for_timeout(300)
                        over = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                        if over > 0:
                            run.fail("overflow", f"{vw}: scrollWidth exceeds innerWidth by {over}px")
                        for c in page.evaluate(CONTRAST_JS):
                            run.fail("contrast", f"{vw}: {c['text']!r} {c['reason']}")
                        tab_problems(run, page, vw)
                        for c in console:
                            run.fail("console", f"{vw}: {c}")
                        done += 1
                    except Exception as e:  # noqa: BLE001
                        run.fail("view", f"{vw}: {e}")
                    finally:
                        ctx.close()
            browser.close()
    finally:
        srv.stop()
    if external:
        run.fail("external requests", f"{len(external)}: {external[:5]}")
    return f"{done} view-widths; {run.failures} failures"


def tab_problems(run, page, vw):
    items = page.evaluate(TABBABLE_JS)
    want = {i["id"]: i["label"] for i in items}
    page.evaluate("window.scrollTo(0, 0); document.activeElement && document.activeElement.blur()")
    seen, no_ring, first = set(), [], None
    for _ in range(len(items) + 40):
        page.keyboard.press("Tab")
        f = page.evaluate(FOCUS_JS)
        if not f:
            continue
        key = f["id"] or f["tag"]
        if key == first:
            break
        first = first or key
        if f["id"]:
            seen.add(f["id"])
        if not f["visible"]:
            no_ring.append(want.get(f["id"], f["tag"]))
    missing = [want[i] for i in want if i not in seen]
    if missing:
        run.fail("tab", f"{vw}: not reachable by Tab: {missing[:8]}")
    if no_ring:
        run.fail("focus", f"{vw}: no visible focus outline: {no_ring[:8]}")


# Tool marks (Lewis, 2026-12-02: "your icons are off"). For every mark on All tools (PipeLearn-only user, so
# 9 cards are locked): the artwork inside the tile (everything but the tile background) is centred within
# 1.5 viewBox units and keeps at least 6 units of padding on each side, and locked cards show the mark in its
# own colour (no grayscale filter), so different tools never collapse into identical grey marks.
ICONS_JS = """() => [...document.querySelectorAll('#catGrid .tc')].map(card => {
  const svg = card.querySelector('svg.mk');
  if (!svg) return {id: card.dataset.tool, missing: true};
  const parts = [...svg.children].filter(n => !(n.tagName === 'rect' && +n.getAttribute('width') >= 42));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const n of parts) { const b = n.getBBox(); x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.width);
    y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y + b.height); }
  return {id: card.dataset.tool, locked: card.classList.contains('locked'),
          filter: getComputedStyle(svg).filter, x0, x1, y0, y1};
})"""


def icon_checks():
    run = Run()
    srv = Server("Hub.PipeLearn.User")
    marks = 0
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            page.goto(srv.base + "/#tools")
            page.wait_for_selector("#catGrid .tc svg.mk", timeout=TIMEOUT_MS)
            for m in page.evaluate(ICONS_JS):
                if m.get("missing"):
                    run.fail("mark", f"{m['id']}: no mark")
                    continue
                marks += 1
                cx = (m["x0"] + m["x1"]) / 2
                if abs(cx - 22) > 1.5:
                    run.fail("centred", f"{m['id']}: artwork centre x {cx:.1f}, want 22 +/- 1.5")
                if m["x0"] < 6 or m["x1"] > 38:
                    run.fail("padding", f"{m['id']}: artwork spans x {m['x0']:.1f} to {m['x1']:.1f}, want 6 to 38")
                if m["locked"] and m["filter"] not in ("none", ""):
                    run.fail("locked colour", f"{m['id']}: filter {m['filter']}")
            browser.close()
    finally:
        srv.stop()
    return f"icons: {marks} marks checked; {run.failures} failures"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--principal", help="comma-separated roles for HUB_DEV_PRINCIPAL")
    g.add_argument("--a11y", action="store_true", help="responsive, contrast, keyboard and console checks")
    g.add_argument("--icons", action="store_true", help="tool marks centred, padded, and in colour when locked")
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    try:
        line = icon_checks() if args.icons else a11y_checks() if args.a11y else principal_checks(args.principal)
    except Exception as e:  # noqa: BLE001 - one line out, detail in the log
        log(f"ERROR {type(e).__name__}: {e}")
        line = f"error: {type(e).__name__} (see test-output/ui_check.log); 1 failures"
    print(line)
    return 0 if line.endswith("; 0 failures") else 1


if __name__ == "__main__":
    sys.exit(main())
