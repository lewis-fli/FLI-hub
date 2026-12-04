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
import re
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

    # 2. every other tool locked (plan-ui-polish 12.2, gap 9, PC6 item 2): class `locked`, one mailto: link to its
    # ownerContact whose visible text is exactly "Request access" and whose accessible name is
    # "Request access (email owner) for <tool>", a visible "No access" chip, and the same background as an
    # available card (white, not a grey wash).
    page.goto(srv.base + "/#tools")
    page.wait_for_selector("#catGrid .tc")
    cards = page.eval_on_selector_all("#catGrid .tc", """els => els.map(e => ({id: e.dataset.tool,
        locked: e.classList.contains('locked'), avail: e.dataset.available, bg: getComputedStyle(e).backgroundColor,
        noAccess: [...e.querySelectorAll('*')].some(x => x.children.length === 0 && x.textContent.trim() === 'No access'
            && x.getBoundingClientRect().width > 0 && getComputedStyle(x).visibility === 'visible' && !x.closest('.sr')),
        req: [...e.querySelectorAll('a[data-request]')].map(a => ({href: a.getAttribute('href'), text: a.textContent.trim(),
            name: a.getAttribute('aria-label')}))}))""")
    avail_bg = next((c["bg"] for c in cards if c["id"] in expect_avail), None)
    locked_ok, bad = 0, []
    for c in cards:
        want_avail = c["id"] in expect_avail
        if want_avail:
            if c["locked"] or c["req"] or c["noAccess"]:
                bad.append(f"{c['id']} available but locked, has a request link or a No access chip")
            continue
        tool = by_id[c["id"]]
        probs = []
        if not c["locked"]:
            probs.append("no locked class")
        if len(c["req"]) != 1:
            probs.append(f"{len(c['req'])} request links")
        else:
            r = c["req"][0]
            if not r["href"].startswith("mailto:" + tool["ownerContact"] + "?"):
                probs.append(f"href {r['href'][:60]}")
            if r["text"] != "Request access":
                probs.append(f"text {r['text']!r}")
            if r["name"] != f"Request access (email owner) for {tool['name']}":
                probs.append(f"name {r['name']!r}")
        if not c["noAccess"]:
            probs.append("no visible No access chip")
        if avail_bg is None or c["bg"] != avail_bg:
            probs.append(f"background {c['bg']} != available {avail_bg}")
        locked_ok += not probs
        if probs:
            bad.append(f"{c['id']}: " + ", ".join(probs))
    n_expected = len(registry) - len(expect_avail)
    greyed = locked_ok
    tok = f"{n_expected} locked with mailto request-access"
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

    # 11. tools with no health source show their registry status only, with no "not monitored" text
    # (plan-ui-polish 12.2, PC6 item 3, AC4 as amended in spec draft 6)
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
                good = label in item["text"] and "not monitored" not in item["text"].lower()
            else:
                good = item["status"] == h.get("state") and "not monitored" not in item["text"].lower()
            if not good:
                probs.append(f"{where} {item}")
        whole = page.inner_text("main")
        if "not monitored" in whole.lower():
            probs.append(f"{where}: 'not monitored' shown in the view")
    t.append("unmonitored shows status only" if not probs else run.fail("unmonitored shows status only", "; ".join(probs[:6])))

    # 12. access-group IDs only on the admin page (plan-ui-polish 12.2, H3, PC6 item 1)
    probs = []
    for where in ("#home", "#tools", "#search/rapid"):
        page.goto(srv.base + "/" + where)
        page.wait_for_selector("html[data-health='loaded']")
        page.wait_for_timeout(200)
        hits = re.findall(r"\bHub\.[A-Za-z]+\.User\b", page.inner_text("body"))
        if hits:
            probs.append(f"{where}: {len(hits)} ({', '.join(sorted(set(hits))[:4])})")
    t.append("group IDs admin-only" if not probs else run.fail("group IDs admin-only", "; ".join(probs)))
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
    # Brand is the official vector logo (svg.fli-bar-logo) plus the "Hub" label.
    logo = brand.locator("svg.fli-bar-logo")
    lbox = logo.bounding_box() if logo.count() == 1 else None
    if "Hub" not in btext or not lbox or lbox["height"] < 20 or not brand.get_attribute("href").endswith("#home"):
        probs.append(f"brand {btext!r} logo {lbox} {brand.get_attribute('href')}")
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
            # UI rule R10 (plan step 11.2): "published" shows relative text inside <time datetime> with the
            # absolute date in title. The relative wording itself is left to the browser (no midnight race here).
            want = f"{ver(tool['version'])} · published "
            tm = tile.locator(f"time[datetime='{tool['published']}']")
            if want not in tile.inner_text():
                probs.append(f"tile text lacks {want!r}: {tile.inner_text()!r}")
            if tm.count() != 1:
                probs.append(f"no <time datetime='{tool['published']}'> in the tile")
            else:
                title, text = tm.get_attribute("title") or "", tm.inner_text().strip()
                if fmt_date(tool["published"]) not in title:
                    probs.append(f"time title {title!r} lacks {fmt_date(tool['published'])!r}")
                if not re.search(r"\b(today|yesterday|ago|tomorrow|in \d)", text, re.I):
                    probs.append(f"time text {text!r} is not relative")
        page.goto(srv.base + "/#tools")
        page.wait_for_selector("#catGrid .tc")
        dl = page.locator(f"#catGrid .tc[data-tool='{tool_id}'] .acts a")
        if dl.count() != 1 or dl.get_attribute("href") != tool["launch"]["url"] or "FLI staff only" not in dl.inner_text():
            probs.append("catalogue download link wrong")
        t.append(tok if not probs else run.fail(tok, "; ".join(probs)))

    # Positive control for "group IDs admin-only" (plan-ui-polish 12.2, H3): the admin table shows every tool's role.
    page.goto(srv.base + "/#admin")
    page.wait_for_function(f"document.querySelectorAll('#regBody tr[data-tool]').length >= {len(registry)}", timeout=TIMEOUT_MS)
    rows = dict(page.eval_on_selector_all("#regBody tr[data-tool]", "els => els.map(e => [e.dataset.tool, e.innerText])"))
    probs = [f"{x['id']} row lacks {x['role']}" for x in registry if x["role"] not in rows.get(x["id"], "")]
    t.append("group IDs on admin" if not probs else run.fail("group IDs on admin", "; ".join(probs[:6])))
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


# ---------------------------------------------------------------- --rules (plan step 11, PC4; docs/ui-rules.md)
# Browser half of the UI rules: R2, R3, R4, R5, R6, R8, R10 and R11. Each token prints only when it passes,
# with its count; a failing token prints "<name> FAIL" and its detail goes to the log.
RULES_USER = "Hub.PipeLearn.User"
RULES_ADMIN = "Hub.Admin,Hub.PipeLearn.User,Hub.RapidCGA.User,Hub.RotateCoordinates.User,Hub.RapidRAG.User"
RULES_VIEWS = {RULES_USER: ["#home", "#tools", "#search/rapid"], RULES_ADMIN: ["#home", "#tools", "#search/rapid", "#admin"]}
# R4 interactive classes (plan step 11, R4 row). key -> (needs disabled, page)
STATE_CLASSES = {
    ".btn": (True, "hub"), ".btn-primary": (True, "hub"), ".btn-ghost": (True, "hub"), ".btn-teal": (True, "hub"),
    ".chip": (True, "hub"), ".seg button": (True, "hub"), ".tile": (False, "hub"),
    ".nav a": (False, "hub"), ".skip": (False, "hub"), ".field input": (True, "hub"),
    ".filters select": (True, "hub"), "#catMine": (True, "hub"), ".ask textarea": (True, "hub"),
    ".ask .meta a": (False, "hub"), ".empty a": (False, "hub"), ".fli-bar-btn": (True, "hub"),
    ".fli-bar-avatar": (True, "hub"), ".fli-bar-brand": (False, "hub"), ".fli-bar-search input": (True, "hub"),
    ".fli-bar-apps a": (False, "hub"), ".fli-bar-user a": (False, "hub"), ".tool-head a": (False, "demo"),
}
STATE_COUNT = len(STATE_CLASSES)  # 22 (plan step 11, R4); .btn-sm is a size modifier, not a separate class
INTERACTIVE = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])'

RULES_PAGE_JS = r"""(SEL) => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]'); };
  const solid = c => { const m = c.match(/[\d.]+/g); return m && (m.length < 4 || +m[3] === 1) ? m.slice(0, 3).map(Number) : null; };
  const bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = solid(getComputedStyle(x).backgroundColor); if (c) return c; } return [255, 255, 255]; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].join('.') : '')) + ' "' + (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 30) + '"';
  const els = [...document.querySelectorAll(SEL)].filter(vis).filter(e => !e.classList.contains('skip'));
  const small = els.map(e => { const r = e.getBoundingClientRect(); return {w: r.width, h: r.height, n: name(e)}; })
    .filter(x => x.w < 24 || x.h < 24).map(x => `${x.n} ${Math.round(x.w)}x${Math.round(x.h)}`);
  const main = document.querySelector('main');
  const acts = [...main.querySelectorAll('.btn,.chip,button')].filter(vis)
    .filter(e => !e.hasAttribute('aria-pressed') && e.getAttribute('aria-current') == null);
  const primaries = acts.filter(e => e.classList.contains('btn-primary')).map(name);
  const filled = acts.filter(e => !e.classList.contains('btn-primary')).filter(e => {
    const own = solid(getComputedStyle(e).backgroundColor); if (!own) return false;
    const under = bgOf(e.parentElement); return own.some((v, i) => Math.abs(v - under[i]) > 2); }).map(name);
  const times = [...document.querySelectorAll('time')].filter(vis).map(t => ({n: name(t), dt: t.getAttribute('datetime'), title: t.getAttribute('title'), text: t.textContent.trim()}));
  return {count: els.length, small, primaries, filled, times};
}"""

STATES_JS = r"""(keys) => {
  const sels = [];
  for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
    const walk = list => { for (const r of list) { if (r.selectorText) sels.push(...r.selectorText.split(',').map(s => s.trim())); if (r.cssRules) walk(r.cssRules); } };
    walk(rs); }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&');
  const has = (key, states) => sels.some(s => states.some(st => new RegExp('(^|\\s)' + esc(key) + '(\\[[^\\]]*\\]|\\.[\\w-]+)*' + esc(st) + '(\\s|$|::|\\[|:)').test(s)));
  const globalFocus = sels.some(s => s === ':focus-visible' || s === '*:focus-visible');
  const barFocus = sels.some(s => s === '.fli-bar :focus-visible');
  const out = {};
  for (const [key, needsDisabled] of keys) {
    const miss = [];
    if (!has(key, [':hover'])) miss.push('hover');
    if (!(has(key, [':focus-visible']) || globalFocus || (barFocus && key.startsWith('.fli-bar')))) miss.push('focus-visible');
    if (!has(key, [':active'])) miss.push('active');
    if (needsDisabled && !has(key, [':disabled', '[disabled]', '[aria-disabled="true"]'])) miss.push('disabled');
    out[key] = miss;
  }
  return out;
}"""

LUM_JS = r"""() => { window.__lum = c => { const m = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
  window.__ratio = (a, b) => { const x = window.__lum(a), y = window.__lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  window.__bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] === 1)) return c; } return 'rgb(255, 255, 255)'; };
  return true; }"""

# (label, view, selector): border measured against the control's own fill and its container's background.
BOUNDARIES = [
    ("search field", "#search/rapid", "#searchInput"), ("tools filter field", "#tools", "#catQ"),
    ("status select", "#tools", "#catStatus"), ("filter chip", "#tools", ".seg button:not([aria-pressed='true'])"),
    ("ghost button", "#tools", ".btn-ghost"), ("ask chip", "#home", ".chip"),
    ("bar search", "#home", "#fli-bar-q"), ("tile edge", "#home", ".tile"),
]
# (label, view, selector): focus ring colour against the container background.
RINGS = [("ring on light", "#home", ".tile"), ("ring on ask card", "#home", "#askInput"),
         ("ring on navy bar", "#home", ".fli-bar-appsbtn")]


def rules_checks():
    run, external, console = Run(), [], []
    log(f"\n=== {datetime.now().isoformat(timespec='seconds')} --rules")
    vw = 0
    n_targets, small = 0, []
    primary_views, primary_bad = 0, []
    times, time_bad = 0, []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            for principal, views in RULES_VIEWS.items():
                srv = Server(principal)
                try:
                    for width in (390, 1280):
                        for view in views:
                            ctx, page = new_page(browser, srv.base, width, external, console)
                            try:
                                load(page, srv.base, view)
                                page.wait_for_timeout(300)
                                r = page.evaluate(RULES_PAGE_JS, INTERACTIVE)
                                vw += 1
                                n_targets += r["count"]
                                small += [f"{principal.split(',')[0]} {view}@{width}: {s}" for s in r["small"]]
                                primary_views += 1
                                if len(r["primaries"]) > 1 or r["filled"]:
                                    primary_bad.append(f"{view}@{width}: primaries {r['primaries']} filled {r['filled'][:6]}")
                                for t in r["times"]:
                                    times += 1
                                    if not (t["dt"] and t["title"] and re.search(r"\b(today|yesterday|ago|tomorrow|in \d)", t["text"], re.I)):
                                        time_bad.append(f"{view}@{width}: {t['n']} title={t['title']!r}")
                            finally:
                                ctx.close()
                    if principal == RULES_ADMIN:
                        tok_b = boundary_tokens(run, browser, srv, external, console)
                        tok_s = state_tokens(run, browser, srv, external, console)
                        tok_a = arrow_tokens(run, browser, srv, external, console)
                        tok_e = escape_tokens(run, browser, srv, external, console)
                        tok_r = reflow_tokens(run, browser, srv, external, console)
                        tok_k = state_case_tokens(run, browser, srv, external, console)
                finally:
                    srv.stop()
        finally:
            browser.close()
    tokens = [f"{vw} view-widths"]
    tokens.append(f"targets ok ({n_targets} elements)" if not small else run.fail("targets", "; ".join(small[:12])))
    tokens.append(f"one primary ({primary_views} views)" if not primary_bad else run.fail("one primary", " | ".join(primary_bad[:8])))
    tokens += [tok_b, tok_s, tok_a, tok_e, tok_r]
    tokens.append(f"times ok ({times} times)" if times and not time_bad else run.fail("times", "; ".join(time_bad[:8]) or "no <time> elements"))
    tokens.append(tok_k)
    if console:
        log("console (not a token): " + "; ".join(console[:5]))
    return "rules: " + "; ".join(tokens) + f"; {run.failures} failures"


def boundary_tokens(run, browser, srv, external, console):
    bad, n = [], 0
    ctx, page = new_page(browser, srv.base, 1280, external, console)
    try:
        for label, view, sel in BOUNDARIES:
            load(page, srv.base, view)
            page.evaluate(LUM_JS)
            r = page.evaluate("""(sel) => { const e = document.querySelector(sel); if (!e) return null;
                const s = getComputedStyle(e); const own = s.backgroundColor; const under = window.__bgOf(e.parentElement);
                const ownSolid = (own.match(/[\\d.]+/g) || []).length < 4 || +own.match(/[\\d.]+/g)[3] === 1;
                const fill = ownSolid ? own : under;
                return {w: s.borderTopWidth, c: s.borderTopColor, a: window.__ratio(s.borderTopColor, fill), b: window.__ratio(s.borderTopColor, under)}; }""", sel)
            if r is None:
                bad.append(f"{label}: {sel} not found on {view}")
                continue
            n += 1
            low = min(r["a"], r["b"])
            if r["w"] == "0px" or low < 3:
                bad.append(f"{label} ({sel}): border {r['w']} {r['c']} {low:.2f}:1")
        for label, view, sel in RINGS:
            load(page, srv.base, view)
            page.evaluate(LUM_JS)
            page.keyboard.press("Shift")
            page.focus(sel)
            r = page.evaluate("""(sel) => { const e = document.querySelector(sel); const s = getComputedStyle(e);
                return {style: s.outlineStyle, c: s.outlineColor, r: window.__ratio(s.outlineColor, window.__bgOf(e.parentElement))}; }""", sel)
            n += 1
            if r["style"] == "none" or r["r"] < 3:
                bad.append(f"{label} ({sel}): outline {r['style']} {r['c']} {r['r']:.2f}:1")
    finally:
        ctx.close()
    return f"boundaries ok ({n} pairs)" if not bad and n >= 9 else run.fail("boundaries", "; ".join(bad) or f"only {n} pairs")


def state_tokens(run, browser, srv, external, console):
    bad = []
    keys = {"hub": [], "demo": []}
    for k, (dis, where) in STATE_CLASSES.items():
        keys[where].append([k, dis])
    ctx, page = new_page(browser, srv.base, 1280, external, console)
    try:
        load(page, srv.base, "#home")
        res = page.evaluate(STATES_JS, keys["hub"])
        page.goto(srv.base + "/bar-demo.html")
        page.wait_for_selector("[data-fli-bar]", timeout=TIMEOUT_MS)
        res.update(page.evaluate(STATES_JS, keys["demo"]))
    finally:
        ctx.close()
    for k, miss in res.items():
        if miss:
            bad.append(f"{k}: no {', '.join(miss)}")
    if not res:
        bad.append("no classes enumerated")
    return f"states ok ({STATE_COUNT} classes)" if not bad else run.fail("states", "; ".join(bad))


# (label, view, list item selector, open-popover selector or None)
ARROW_LISTS = [("home tiles", "#home", "#toolGroups .tile", None),
               ("all tools actions", "#tools", "#catGrid .tc .acts a, #catGrid .tc .acts button", None),
               ("search results", "#search/rapid", "#searchResults .ritem a, #searchResults .ritem button", None),
               ("app switcher", "#home", ".fli-bar-apps a", ".fli-bar-appsbtn")]


def arrow_tokens(run, browser, srv, external, console):
    bad = []
    for label, view, sel, opener in ARROW_LISTS:
        ctx, page = new_page(browser, srv.base, 1280, external, console)
        try:
            load(page, srv.base, view)
            if opener:
                page.click(opener)
                page.wait_for_selector(sel.split(",")[0].strip(), state="visible", timeout=TIMEOUT_MS)
            items = page.locator(sel)
            if items.count() < 2:
                bad.append(f"{label}: fewer than 2 items")
                continue
            items.nth(0).focus()
            idx = "els => els.indexOf(document.activeElement)"
            steps = [("ArrowRight", lambda i: i == 1), ("ArrowLeft", lambda i: i == 0),
                     ("ArrowDown", lambda i: i > 0), ("ArrowUp", lambda i: i == 0)]
            for key, ok in steps:
                page.keyboard.press(key)
                i = page.eval_on_selector_all(sel, idx)
                if not ok(i):
                    bad.append(f"{label}: {key} left focus at index {i}")
                    break
            else:
                href = items.nth(0).get_attribute("href") or ""
                before = len(external)
                with_hash = page.url
                # A keyboard Enter on a link fires its click (activation). Record it, and stop mailto: links
                # from handing off to the OS mail client, which fires no request and leaves the URL unchanged.
                page.evaluate("""() => { window.__activated = []; document.addEventListener('click', e => {
                    const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
                    window.__activated.push(a.getAttribute('href')); if (a.protocol === 'mailto:') e.preventDefault(); }, true); }""")
                page.keyboard.press("Enter")
                page.wait_for_timeout(400)
                opened = page.evaluate("window.__opened || []")
                activated = page.evaluate("window.__activated || []")
                # Activation counts only for mailto: links (they fire no request). Launch links must show a
                # popup, an external request or a URL change, as plan step 11 requires.
                mail_ok = href.startswith("mailto:") and href in activated
                if not (mail_ok or len(external) > before or opened or page.url != with_hash):
                    bad.append(f"{label}: Enter did not open {href[:60]!r}")
        except Exception as e:  # noqa: BLE001
            bad.append(f"{label}: {e}".splitlines()[0])
        finally:
            ctx.close()
    return "arrows ok (4 lists)" if not bad else run.fail("arrows", "; ".join(bad))


def escape_tokens(run, browser, srv, external, console):
    bad = []
    for label, btn, pop in [("app switcher", ".fli-bar-appsbtn", ".fli-bar-apps"), ("account", ".fli-bar-avatar", ".fli-bar-user")]:
        ctx, page = new_page(browser, srv.base, 1280, external, console)
        try:
            load(page, srv.base, "#home")
            page.click(btn)
            page.wait_for_selector(pop, state="visible", timeout=TIMEOUT_MS)
            page.keyboard.press("Tab")
            page.keyboard.press("Escape")
            page.wait_for_timeout(200)
            shut = not page.is_visible(pop)
            back = page.evaluate("(s) => document.activeElement === document.querySelector(s)", btn)
            if not (shut and back):
                bad.append(f"{label}: closed={shut} focus back on button={back}")
        except Exception as e:  # noqa: BLE001
            bad.append(f"{label}: {e}".splitlines()[0])
        finally:
            ctx.close()
    return "escape ok (2 popovers)" if not bad else run.fail("escape", "; ".join(bad))


OBSERVE_JS = r"""(ids) => { window.__muts = [];
  for (const id of ids) { const el = document.getElementById(id); if (!el) { window.__muts.push(id + ' missing'); continue; }
    new MutationObserver(recs => { for (const r of recs) { if (r.type !== 'childList') continue;
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!(t && t.closest('[data-status]'))) window.__muts.push(id + ': ' + (t ? (t.id || t.className || t.tagName) : '?')); } })
      .observe(el, {childList: true, subtree: true}); }
  return true; }"""


def reflow_tokens(run, browser, srv, external, console):
    bad = []
    for view, ids, focus in [("#home", ["toolGroups", "catGrid"], "#toolGroups .tile"), ("#search/rapid", ["searchResults"], None)]:
        ctx, page = new_page(browser, srv.base, 1280, external, console)
        held = []
        page.route("**/api/health", lambda route: held.append(route))
        try:
            page.goto(srv.base + "/" + view)
            page.wait_for_selector("html[data-loaded='tools']", timeout=TIMEOUT_MS)
            page.wait_for_timeout(200)
            page.evaluate(OBSERVE_JS, ids)
            if focus:
                page.focus(focus)
                page.evaluate("() => { window.__focused = document.activeElement; }")
            deadline = time.time() + 10
            while not held and time.time() < deadline:
                page.wait_for_timeout(50)
            for r in held:
                r.continue_()
            page.wait_for_selector("html[data-health='loaded']", timeout=TIMEOUT_MS)
            page.wait_for_timeout(300)
            muts = page.evaluate("window.__muts")
            for m in muts[:6]:
                bad.append(f"{view} {m}")
            if focus and not page.evaluate("() => window.__focused === document.activeElement && window.__focused.isConnected"):
                bad.append(f"{view}: focused tile lost when health arrived")
        except Exception as e:  # noqa: BLE001
            bad.append(f"{view}: {e}".splitlines()[0])
        finally:
            ctx.close()
    return "no reflow (3 lists)" if not bad else run.fail("no reflow", "; ".join(bad))


ERROR_OK = re.compile(r"(sign[- ]in|network|/healthz)", re.I)


def state_case_tokens(run, browser, srv, external, console):
    bad, n = [], 0
    # 1. skeleton while /api/tools is delayed
    ctx, page = new_page(browser, srv.base, 1280, external, console)
    held = []
    page.route("**/api/tools", lambda route: held.append(route))
    try:
        page.goto(srv.base + "/#home")
        page.wait_for_timeout(600)
        sk = page.evaluate("() => ({busy: document.getElementById('toolGroups')?.getAttribute('aria-busy'), n: document.querySelectorAll('#toolGroups .skeleton').length})")
        n += 1
        if sk["busy"] != "true" or sk["n"] < 1:
            bad.append(f"skeleton while /api/tools loads: aria-busy={sk['busy']} skeletons={sk['n']}")
        for r in held:
            r.continue_()
    finally:
        ctx.close()
    # 2-5. a 500 from each endpoint shows an error naming it and what to check
    for ep, view in [("/api/tools", "#home"), ("/api/health", "#home"), ("/api/announcements", "#home"), ("/api/registry-report", "#admin")]:
        ctx, page = new_page(browser, srv.base, 1280, external, console)
        page.route("**" + ep, lambda route: route.fulfill(status=500, body="test failure"))
        try:
            page.goto(srv.base + "/" + view)
            page.wait_for_timeout(1200)
            texts = page.evaluate("""() => [...document.querySelectorAll('[role=alert], .err, .notice')]
                .filter(e => e.offsetParent !== null).map(e => e.innerText)""")
            n += 1
            if not any(ep in t and ERROR_OK.search(t) for t in texts):
                bad.append(f"500 on {ep}: no error naming it and what to check (seen: {[t[:60] for t in texts]})")
        finally:
            ctx.close()
    # 6. search with no matches, 7. empty announcements: the empty state says why ("because")
    for label, view, route, sel in [("no search matches", "#search/zzqqxx", None, "#searchResults"),
                                    ("no announcements", "#home", "**/api/announcements", "#annList")]:
        ctx, page = new_page(browser, srv.base, 1280, external, console)
        if route:
            page.route(route, lambda r: r.fulfill(status=200, content_type="application/json", body='{"items":[]}'))
        try:
            page.goto(srv.base + "/" + view)
            page.wait_for_timeout(1200)
            text = page.evaluate("(s) => (document.querySelector(s) || {}).innerText || ''", sel)
            n += 1
            if "because" not in text.lower():
                bad.append(f"{label}: empty state does not say why ({text.strip()[:80]!r})")
        finally:
            ctx.close()
    return f"skeleton empty error ok ({n} cases)" if not bad and n >= 7 else run.fail("skeleton empty error", "; ".join(bad))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--principal", help="comma-separated roles for HUB_DEV_PRINCIPAL")
    g.add_argument("--a11y", action="store_true", help="responsive, contrast, keyboard and console checks")
    g.add_argument("--icons", action="store_true", help="tool marks centred, padded, and in colour when locked")
    g.add_argument("--rules", action="store_true", help="UI rules R2-R6, R8, R10, R11 (plan step 11)")
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    try:
        line = rules_checks() if args.rules else icon_checks() if args.icons else a11y_checks() if args.a11y else principal_checks(args.principal)
    except Exception as e:  # noqa: BLE001 - one line out, detail in the log
        log(f"ERROR {type(e).__name__}: {e}")
        line = f"error: {type(e).__name__} (see test-output/ui_check.log); 1 failures"
    print(line)
    return 0 if line.endswith("; 0 failures") else 1


if __name__ == "__main__":
    sys.exit(main())
