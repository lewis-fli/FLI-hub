/* FLI Hub front end. Data comes only from the hub API (docs/api-contract.md); no external requests. */
(function () {
  "use strict";

  var CATS = { integrity: "Integrity engineering", learning: "Knowledge & learning", projects: "Projects & time", utilities: "Utilities" };
  var PILL = { live: "Live", pilot: "Pilot", prototype: "Prototype", retired: "Retired", asleep: "Asleep", down: "Down", desktop: "Desktop download", checking: "Checking…" };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var VIEWS = ["home", "tools", "search", "admin"];
  var state = { me: null, tools: [], health: null, catFilter: "" };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
    return m ? (+m[3]) + " " + MONTHS[+m[2] - 1] + " " + m[1] : esc(ymd || "");
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  /* UI rule R10: relative text, with the absolute date or time in the title (docs/ui-rules.md). */
  function plural(n, unit) { return n + " " + unit + (n === 1 ? "" : "s") + " ago"; }
  function relDate(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
    if (!m) return esc(ymd || "");
    var then = new Date(+m[1], +m[2] - 1, +m[3]), now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.round((today - then) / 86400000), text;
    if (days === 0) text = "today";
    else if (days === 1) text = "yesterday";
    else if (days === -1) text = "tomorrow";
    else if (days < 0) text = "in " + (-days) + " days";
    else if (days < 14) text = plural(days, "day");
    else if (days < 63) text = plural(Math.round(days / 7), "week");
    else if (days < 365) text = plural(Math.round(days / 30.4), "month");
    else text = plural(Math.round(days / 365), "year");
    return '<time datetime="' + esc(m[0]) + '" title="' + fmtDate(ymd) + '">' + text + "</time>";
  }
  function relTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var mins = Math.round((Date.now() - d.getTime()) / 60000), text;
    if (mins < 1) text = "less than a minute ago";
    else if (mins < 60) text = mins + " min ago";
    else if (mins < 1440) text = plural(Math.round(mins / 60), "hour");
    else text = plural(Math.round(mins / 1440), "day");
    var abs = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ", " + fmtTime(iso);
    return '<time datetime="' + esc(d.toISOString()) + '" title="' + esc(abs) + '">' + text + "</time>";
  }
  function ver(v) { v = String(v || ""); return /^v/i.test(v) ? v : "v" + v; }
  function mark(t, cls) { return window.FLIBar ? window.FLIBar.mark(t, "mk" + (cls ? " " + cls : "")) : ""; }
  function isDesktop(t) { return t.launch && t.launch.type === "desktop"; }
  function isRag(t) { return t.launch && t.launch.type === "rag-ask"; }
  function ragEntry() { for (var i = 0; i < state.tools.length; i++) if (isRag(state.tools[i])) return state.tools[i]; return null; }

  /* The Ask URL, exactly as the plan states: launch.url + ?q= + encodeURIComponent(text). */
  function askHref(text) {
    var base = ragEntry().launch.url;
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + "q=" + encodeURIComponent(text);
  }
  function askRag(text) {
    text = String(text || "").trim().slice(0, 1000);
    if (!text || !ragEntry()) return;
    window.open(askHref(text), "_blank", "noopener");
  }

  function mailto(t) {
    return "mailto:" + t.ownerContact + "?subject=" + encodeURIComponent("Access request: " + t.name + " (" + t.role + ")") +
      "&body=" + encodeURIComponent("Please add me to the group for " + t.role + " so I can use " + t.name + ".");
  }
  /* How a tool opens (spec 5.3: web / desktop download with version / opens Rapid RAG). Returns HTML: the
     published date is a <time> element (R10). Restored after gate 12.9 round 1, change 1. */
  function howOpens(t) {
    if (isDesktop(t)) return "Desktop download · " + esc(ver(t.version)) + " · published " + relDate(t.published);
    if (isRag(t)) return "Opens Rapid RAG in a new tab";
    return "Opens in a new tab";
  }
  function pill(kind, text) { return '<span class="pill p-' + kind + '">' + esc(text || PILL[kind] || kind) + "</span>"; }

  /* Status: desktop tools show "Desktop download". A tool with no health source (state "unmonitored") shows
     its registry status only (spec draft 6, AC4; plan-ui-polish 12.5). Monitored tools show Live / Asleep /
     Down from /api/health. */
  function statusHtml(t) {
    if (isDesktop(t)) return '<span class="pills" data-status="desktop">' + pill("desktop") + "</span>";
    var h = state.health ? state.health[t.id] : null;
    if (!state.health) return '<span class="pills" data-status="checking">' + pill("checking") + "</span>";
    if (!h || h.state === "unmonitored") {
      return '<span class="pills" data-status="unmonitored">' + pill(PILL[t.status] ? t.status : "retired", PILL[t.status] || t.status) + "</span>";
    }
    var s = PILL[h.state] ? h.state : "down";
    return '<span class="pills" data-status="' + s + '">' + pill(s) +
      (t.status !== "live" && PILL[t.status] ? pill(t.status) : "") +
      (h.label ? ' <span class="nm">' + esc(h.label) + "</span>" : "") + "</span>";
  }

  /* UI rule R8: when health arrives, update each status in place. Lists are never rebuilt under the user,
     so focus and reading position survive. Only the [data-status] element's own children change. */
  function updateStatuses() {
    var byId = {};
    state.tools.forEach(function (t) { byId[t.id] = t; });
    ["toolGroups", "catGrid", "searchResults"].forEach(function (id) {
      $(id).querySelectorAll("[data-tool]").forEach(function (box) {
        var t = byId[box.getAttribute("data-tool")], el = box.querySelector("[data-status]");
        if (!t || !el) return;
        var tmp = document.createElement("div");
        tmp.innerHTML = statusHtml(t);
        var fresh = tmp.firstChild;
        el.setAttribute("data-status", fresh.getAttribute("data-status"));
        el.innerHTML = fresh.innerHTML;
      });
    });
  }

  function launchAttrs(t) {
    return 'href="' + esc(t.launch.url) + '"' + (isDesktop(t) ? "" : ' target="_blank" rel="noopener"');
  }

  /* ---------- home ---------- */
  function renderHome() {
    var first = String((state.me && state.me.name) || "").trim().split(/\s+/)[0];
    var hr = new Date().getHours();
    $("h-home").textContent = (hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening") + (first ? ", " + first : "");

    var rag = ragEntry();
    $("askForm").hidden = !rag;
    if (rag) {
      $("askAccess").innerHTML = rag.available ? "" :
        'Rapid RAG checks your access when it opens. <a href="' + esc(mailto(rag)) + '">Request access (email owner)</a>';
    }

    /* One grid of your tools, category as a label on each tile (plan-ui-polish 12.4; R1, R8; gaps 3, 4, 5).
       Each tile is one link; the action label is visual only, so there is no nested control. */
    var mine = [];
    Object.keys(CATS).forEach(function (c) {
      state.tools.forEach(function (t) { if (t.category === c && t.available) mine.push(t); });
    });
    var more = state.tools.filter(function (t) { return !t.available; }).length;
    $("homeCount").innerHTML = (mine.length ? mine.length + " tool" + (mine.length === 1 ? "" : "s") + " ready for you." : "No tools are ready for you yet.") +
      (more ? ' <a href="#tools">' + more + " more you can request</a>" : "");
    var h = mine.map(function (t) {
      return '<a class="tile" data-tool="' + esc(t.id) + '" ' + launchAttrs(t) + ">" +
        '<span class="t-top">' + mark(t) + '<span class="t-head"><span class="t-name">' + esc(t.name) + "</span>" +
        '<span class="t-cat">' + esc(CATS[t.category] || t.category) + "</span>" +
        (isDesktop(t) ? '<span class="t-meta">' + esc(ver(t.version)) + " · published " + relDate(t.published) + "</span>" : "") +
        "</span></span>" +
        '<span class="t-sub">' + esc(t.summary) + "</span>" +
        '<span class="t-foot">' + statusHtml(t) + '<span class="t-act" aria-hidden="true">' + (isDesktop(t) ? "Download" : "Open") + "</span></span>" +
        (isDesktop(t) ? '<span class="sr"> (download, FLI staff only)</span>' : isRag(t) ? "" : '<span class="sr"> (opens in a new tab)</span>') + "</a>";
    }).join("");
    $("toolGroups").innerHTML = mine.length ? '<div class="tiles">' + h + "</div>" :
      '<div class="card empty">Your tools appear here. There are none yet because your account isn\'t in any tool\'s access group. <a href="#tools">Browse all tools</a> to request access.</div>';
    $("toolGroups").setAttribute("aria-busy", "false");
  }

  function renderAnnouncements(items) {
    $("annList").innerHTML = items.length ? items.map(function (a) {
      return '<li><span class="tag">' + esc(a.tag) + '</span><span class="title">' + esc(a.title) + "</span>" +
        relDate(a.date) + '<span class="body">' + esc(a.body) + "</span></li>";
    }).join("") : '<li><span class="body">Hub news and new tool releases appear here. There are none yet because nothing has been posted.</span></li>';
    $("annList").setAttribute("aria-busy", "false");
  }

  /* ---------- catalogue ---------- */
  function renderSeg() {
    /* Category chips with counts (plan-ui-polish 12.5, gap 3). */
    var n = function (c) { return state.tools.filter(function (t) { return !c || t.category === c; }).length; };
    var h = '<button type="button" aria-pressed="' + (state.catFilter === "") + '" data-cat="">All <span class="n">' + n("") + "</span></button>";
    Object.keys(CATS).forEach(function (c) {
      h += '<button type="button" aria-pressed="' + (state.catFilter === c) + '" data-cat="' + c + '">' + CATS[c] + ' <span class="n">' + n(c) + "</span></button>";
    });
    $("catSeg").innerHTML = h;
  }
  /* Request access: visible text "Request access", accessible name naming the owner email and the tool
     (spec draft 6, AC2: marked No access, with a Request access link to the owner). */
  function requestLink(t) {
    return '<a class="btn btn-ghost btn-sm" data-request href="' + esc(mailto(t)) + '" aria-label="Request access (email owner) for ' +
      esc(t.name) + '">Request access</a>';
  }
  function card(t) {
    var ok = t.available, act;
    /* UI rule R6: card actions are secondary (ghost); All tools has no primary action (Lewis, 2026-12-02).
       A locked card stays white, with a No access chip (plan-ui-polish 12.5, gap 9); one owner meta line and no
       access-group ID (H3, gap 10). The class "locked" stays. */
    if (!ok) act = requestLink(t);
    else if (isDesktop(t)) act = '<a class="btn btn-ghost btn-sm" ' + launchAttrs(t) + '>Download<span class="q"> (FLI staff only)</span></a>';
    else act = '<a class="btn btn-ghost btn-sm" ' + launchAttrs(t) + ">" + (isRag(t) ? "Open Rapid RAG" : "Open") +
      '<span class="sr"> ' + esc(t.name) + " (new tab)</span></a>";
    return '<article class="card tc' + (ok ? "" : " locked") + '" data-tool="' + esc(t.id) + '" data-available="' + ok + '">' +
      '<div class="top">' + mark(t) + '<div class="tc-head"><h3>' + esc(t.name) + "</h3>" +
      '<span class="t-cat">' + esc(CATS[t.category] || t.category) + "</span></div></div>" +
      "<p>" + esc(t.summary) + "</p>" +
      '<p class="meta">Owner: ' + esc(t.owner) + " · " + howOpens(t) + "</p>" +
      '<div class="acts"><span class="st">' + statusHtml(t) + (ok ? "" : pill("locked", "No access")) +
      (isDesktop(t) ? '<span class="ver">' + esc(ver(t.version)) + "</span>" : "") + "</span>" + act + "</div></article>";
  }
  function renderCat() {
    var q = $("catQ").value.trim().toLowerCase(), st = $("catStatus").value, mine = $("catMine").checked;
    var list = state.tools.filter(function (t) {
      if (state.catFilter && t.category !== state.catFilter) return false;
      if (st === "desktop" ? !isDesktop(t) : (st && t.status !== st)) return false;
      if (mine && !t.available) return false;
      if (q && haystack(t).indexOf(q) < 0) return false;
      return true;
    });
    $("catGrid").innerHTML = list.map(card).join("") ||
      '<div class="card empty">Tools appear here. None show because the filters exclude every tool. Clear the filters to see everything.</div>';
    $("catGrid").setAttribute("aria-busy", "false");
    var locked = list.filter(function (t) { return !t.available; }).length;
    $("catCount").textContent = list.length + " of " + state.tools.length + " tools" + (locked ? " · " + locked + " need access" : "");
  }
  function haystack(t) {
    return [t.id, t.name, t.summary, t.owner, CATS[t.category] || t.category, (t.tags || []).join(" ")].join(" ").toLowerCase();
  }

  /* ---------- search ---------- */
  function renderSearch() {
    var q = $("searchInput").value.trim(), ql = q.toLowerCase(), rag = ragEntry();
    $("searchAsk").hidden = !(q && rag);
    if (q && rag) $("searchAskText").textContent = "Ask Rapid RAG about “" + q + "”?";
    if (!q) { $("searchResults").hidden = true; $("searchCount").textContent = "Type to search " + state.tools.length + " tools."; return; }
    var words = ql.split(/\s+/);
    var list = state.tools.filter(function (t) {
      var h = haystack(t);
      return words.every(function (w) { return h.indexOf(w) >= 0; });
    });
    $("searchCount").textContent = list.length + " tool" + (list.length === 1 ? "" : "s") + " match “" + q + "”";
    $("searchResults").hidden = false;
    if (!list.length) {
      $("searchResults").innerHTML = '<p class="empty">No tool matches “' + esc(q) + '” because no tool\'s name, purpose, owner or category contains every word you typed. Try fewer words, or <a href="#tools">browse all tools</a>.</p>';
      return;
    }
    $("searchResults").innerHTML = list.map(function (t) {
      var act = t.available
        ? '<a class="btn btn-ghost btn-sm" ' + launchAttrs(t) + ">" + (isDesktop(t) ? "Download" : "Open") + '<span class="sr"> ' + esc(t.name) + "</span></a>"
        : requestLink(t);
      return '<div class="ritem" data-tool="' + esc(t.id) + '">' + mark(t) + '<div class="grow"><b>' + esc(t.name) + "</b>" +
        '<span class="sub">' + esc(t.summary) + "</span>" + statusHtml(t) + "</div>" + act + "</div>";
    }).join("");
  }

  /* ---------- admin ---------- */
  function renderAdmin(rep) {
    $("admEntries").textContent = rep.entries;
    $("admSchema").innerHTML = rep.schema.ok ? '<span class="ok">Valid</span>' : '<span class="bad">' + rep.schema.errors.length + " error" + (rep.schema.errors.length === 1 ? "" : "s") + "</span>";
    $("admErrors").hidden = rep.schema.ok;
    $("admErrors").innerHTML = (rep.schema.errors || []).map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("");
    var times = Object.keys(rep.health || {}).map(function (k) { return rep.health[k].checkedAt; }).filter(Boolean).sort();
    $("admChecked").innerHTML = times.length ? relTime(times[times.length - 1]) : "Not checked yet";
    $("regBody").innerHTML = state.tools.map(function (t) {
      var h = (rep.health || {})[t.id] || {}, src = (t.health && t.health.source) || "none";
      var launch = esc(t.launch.type) + (isDesktop(t) ? " · " + esc(ver(t.version)) + " · published " + relDate(t.published) : "");
      var hs = h.state ? (h.state === "unmonitored" ? "not monitored" : (PILL[h.state] || h.state)) : "not checked yet";
      return '<tr data-tool="' + esc(t.id) + '"><td><code class="nw">' + esc(t.id) + "</code></td><td><b>" + esc(t.name) + "</b></td>" +
        "<td><code>" + esc(t.launch.url) + '</code><span class="sub">' + launch + "</span></td>" +
        "<td><code>" + esc(t.role).replace(/\./g, ".<wbr>") + "</code></td>" +
        '<td data-health><code class="nw">' + esc(src) + '</code><span class="sub">' + esc(hs) + (h.label ? " · " + esc(h.label) : "") +
        (h.checkedAt ? " · " + relTime(h.checkedAt) : "") + "</span></td>" +
        "<td>" + pill(PILL[t.status] ? t.status : "retired", PILL[t.status] || t.status) + "</td>" +
        "<td>" + esc(t.owner) + '<span class="sub">' + esc(t.ownerContact) + "</span></td></tr>";
    }).join("");
    $("regBody").setAttribute("aria-busy", "false");
  }

  /* ---------- routing ---------- */
  var adminLoaded = false;
  function route() {
    var raw = location.hash.replace(/^#/, ""), slash = raw.indexOf("/");
    var v = slash >= 0 ? raw.slice(0, slash) : raw, arg = slash >= 0 ? decodeURIComponent(raw.slice(slash + 1)) : "";
    if (VIEWS.indexOf(v) < 0) v = "home";
    VIEWS.forEach(function (n) { $("view-" + n).hidden = n !== v; });
    document.querySelectorAll(".nav a[data-view]").forEach(function (a) {
      if (a.getAttribute("data-view") === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (v === "search") {
      if (arg) $("searchInput").value = arg;
      renderSearch();
    }
    if (v === "admin") {
      var admin = !!(state.me && state.me.isAdmin);
      $("adminDenied").hidden = admin;
      $("adminBody").hidden = !admin;
      /* Non-admins get no registry rows at all, not even loading skeletons. */
      if (!admin && state.me) { $("regBody").innerHTML = ""; $("regBody").setAttribute("aria-busy", "false"); }
      if (admin && !adminLoaded) {
        adminLoaded = true;
        getJson("/api/registry-report").then(renderAdmin).catch(function (e) {
          adminLoaded = false;
          ["admEntries", "admSchema", "admChecked"].forEach(function (id) { $(id).textContent = "Not loaded"; });
          $("regBody").innerHTML = ""; $("regBody").setAttribute("aria-busy", "false");
          showError(e);
        });
      }
    }
    closeNav();
  }
  function focusSearch() { var i = $("searchInput"); i.focus(); i.select(); }

  /* ---------- nav drawer (narrow screens) ---------- */
  /* UI rule R7: the drawer stays visible (.nav-closing) while it slides out, then hides. Under
     prefers-reduced-motion there is no transition, so it hides at once (transitionend would never fire). */
  function closeNav() {
    var b = document.body;
    if (!b.classList.contains("nav-open")) return;
    b.classList.remove("nav-open");
    if (window.FLIBar) window.FLIBar.setMenuExpanded(false);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !window.matchMedia("(max-width:900px)").matches) return;
    b.classList.add("nav-closing");
    var done = function () { b.classList.remove("nav-closing"); $("nav").removeEventListener("transitionend", done); };
    $("nav").addEventListener("transitionend", done);
    setTimeout(done, 300);
  }
  function wireBar() {
    if (!window.FLIBar) return;
    var toggle = function () {
      var open = !document.body.classList.contains("nav-open");
      document.body.classList.toggle("nav-open", open);
      window.FLIBar.setMenuExpanded(open);
      if (open) { var a = document.querySelector(".nav a"); if (a) a.focus(); }
    };
    var mq = window.matchMedia("(max-width:900px)");
    /* The menu button exists only while the nav is a drawer (900px and below). */
    var apply = function () { window.FLIBar.setMenu(mq.matches ? toggle : null, "nav"); if (!mq.matches) closeNav(); };
    if (mq.addEventListener) mq.addEventListener("change", apply); else mq.addListener(apply);
    apply();
  }

  /* ---------- data ---------- */
  function getJson(p) {
    return fetch(p, { credentials: "same-origin", headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) { var e = new Error(p + " returned " + r.status); e.status = r.status; e.endpoint = p; throw e; }
      return r.json();
    }, function (err) { var e = new Error(p + " could not be reached"); e.endpoint = p; e.network = true; throw e; });
  }
  /* UI rule R11: every error says what failed (the endpoint) and what to check. */
  var WHAT = { "/api/me": "your account", "/api/tools": "your tools", "/api/health": "tool health",
    "/api/announcements": "announcements", "/api/registry-report": "the registry report" };
  function errorText(e) {
    var ep = (e && e.endpoint) || "the Hub", what = WHAT[ep] || "the Hub";
    if (e && e.status === 401) return "You're not signed in, so " + what + " (" + ep + ") didn't load. Reload the page to sign in.";
    return "Couldn't load " + what + " (" + (e && e.message ? e.message : ep + " failed") + "). Check you're still signed in " +
      "(reload to sign in again) and that your network connection works. If both are fine, the Hub itself may be down: /healthz shows its status.";
  }
  var errors = [];
  function showError(e) {
    var el = $("loadError");
    errors.push(errorText(e));
    el.hidden = false;
    el.innerHTML = errors.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
  }
  function rerenderStatus() { renderHome(); renderSeg(); renderCat(); if (!$("view-search").hidden) renderSearch(); }

  function init() {
    wireBar();
    renderSeg();
    route();
    Promise.all([getJson("/api/me"), getJson("/api/tools")]).then(function (r) {
      state.me = r[0];
      state.tools = r[1].tools || [];
      $("adminNav").hidden = !state.me.isAdmin;
      if (window.FLIBar) { window.FLIBar.setUser(state.me); window.FLIBar.setTools(state.tools); }
      rerenderStatus();
      route();
      document.documentElement.setAttribute("data-loaded", "tools");
      return getJson("/api/health").then(function (d) {
        state.health = d.health || {};
        updateStatuses();
        document.documentElement.setAttribute("data-health", "loaded");
      });
    }).catch(function (e) {
      if (e && e.endpoint !== "/api/health") {
        ["toolGroups", "catGrid"].forEach(function (id) { $(id).innerHTML = ""; $(id).setAttribute("aria-busy", "false"); });
      }
      showError(e);
    });
    getJson("/api/announcements").then(function (d) {
      renderAnnouncements(d.items || []);
      document.documentElement.setAttribute("data-announcements", "loaded");
    }).catch(function (e) {
      /* Never show a failure as an empty list (R11). */
      $("annList").innerHTML = '<li class="err" role="alert"><span class="body">' + esc(errorText(e)) + "</span></li>";
      $("annList").setAttribute("aria-busy", "false");
    });
  }

  /* ---------- events ---------- */
  $("askForm").addEventListener("submit", function (e) { e.preventDefault(); askRag($("askInput").value); });
  $("askInput").addEventListener("input", function () { $("askCount").textContent = $("askInput").value.length + " / 1000 characters"; });
  $("askInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("askForm").requestSubmit(); }
  });
  document.querySelectorAll(".chip").forEach(function (b) {
    b.addEventListener("click", function () {
      $("askInput").value = b.textContent; $("askInput").dispatchEvent(new Event("input")); $("askInput").focus();
    });
  });
  $("catSeg").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cat]"); if (!b) return;
    state.catFilter = b.getAttribute("data-cat"); renderSeg(); renderCat();
    var again = $("catSeg").querySelector('[data-cat="' + state.catFilter + '"]'); if (again) again.focus();
  });
  ["catQ", "catStatus", "catMine"].forEach(function (id) { $(id).addEventListener("input", renderCat); $(id).addEventListener("change", renderCat); });
  $("searchForm").addEventListener("submit", function (e) { e.preventDefault(); renderSearch(); });
  $("searchInput").addEventListener("input", renderSearch);
  $("searchAskBtn").addEventListener("click", function () { askRag($("searchInput").value); });
  $("scrim").addEventListener("click", closeNav);
  /* UI rule R5: arrow keys move focus within each list of tools; Enter opens the focused tool natively. */
  [["toolGroups", ".tile"], ["catGrid", ".acts a, .acts button"], ["searchResults", ".ritem a, .ritem button"]].forEach(function (l) {
    $(l[0]).addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      var items = Array.prototype.slice.call($(l[0]).querySelectorAll(l[1]));
      var i = items.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, i + step))].focus();
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("nav-open")) { closeNav(); if (window.FLIBar) window.FLIBar.focusMenu(); }
  });
  window.addEventListener("hashchange", route);
  /* Ctrl+K and the bar's search box both arrive here (bar.js dispatches fli-bar:search in the hub). */
  window.addEventListener("fli-bar:search", function (e) {
    var q = e.detail && e.detail.q;
    if (q) $("searchInput").value = q;
    if (location.hash.indexOf("#search") !== 0) history.pushState(null, "", "#search");
    route(); /* show the view now, so the box can take focus */
    focusSearch();
  });

  init();
})();
