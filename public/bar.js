/*
 * FLI platform bar (spec 5.1). One script, no dependencies, no external requests.
 *
 * In the hub:   <body><script src="/bar.js"></script> ...   (the page sets <html data-fli-hub>)
 * In a tool:    <script src="https://<hub host>/bar.js"></script>   (Phase 2; the bar sits ABOVE the
 *               tool's own navigation and never replaces it)
 *
 * The hub page feeds the bar through window.FLIBar.setUser(me) / setTools(tools) / setMenu(fn).
 * In a tool page the bar fetches /api/me and /api/tools from the hub itself; if that fails (for example
 * cross-origin before Phase 2 adds CORS), the switcher falls back to a link to the hub catalogue.
 */
(function () {
  "use strict";
  if (window.FLIBar) return;

  var script = document.currentScript;
  var hubOrigin = script && script.src ? new URL(script.src, location.href).origin : location.origin;
  var inHub = function () {
    return hubOrigin === location.origin && document.documentElement.hasAttribute("data-fli-hub");
  };
  var hubUrl = function (hash) { return (inHub() ? "" : hubOrigin) + "/" + (hash || ""); };

  var CSS = [
    ".fli-bar{position:sticky;top:0;z-index:1000;height:52px;background:#142C47;color:#FFFFFF;display:flex;align-items:center;gap:8px;padding:0 12px;box-sizing:border-box;",
    "font-family:'Segoe UI',system-ui,-apple-system,Roboto,'Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:20px}",
    ".fli-bar *{box-sizing:border-box}",
    ".fli-bar :focus-visible{outline:3px solid #5EC3E7;outline-offset:2px;border-radius:8px}",
    ".fli-bar-btn{background:#142C47;border:0;color:#FFFFFF;width:40px;height:40px;border-radius:8px;display:inline-grid;place-items:center;flex:none;cursor:pointer;padding:0;font:inherit}",
    ".fli-bar-btn:hover{background:#24405F}",
    ".fli-bar-btn:active{background:#2E4E72}",
    ".fli-bar-btn svg{width:22px;height:22px}",
    ".fli-bar-btn[disabled]{color:#8DA0B5;cursor:not-allowed;background:#142C47}",
    ".fli-bar-brand{display:flex;align-items:center;gap:12px;color:#FFFFFF;text-decoration:none;margin-left:4px;flex:none;border-radius:8px;min-height:40px}",
    ".fli-bar-brand:hover{opacity:.9}",
    ".fli-bar-brand:active{opacity:.8}",
    ".fli-bar-logo{display:block;height:24px;width:auto;flex:none}",
    ".fli-bar-hub{font-weight:600;border-left:1px solid #5C7590;padding-left:12px;color:#FFFFFF}",
    ".fli-bar-search{flex:1;display:flex;justify-content:center;min-width:0;padding:0 16px;margin:0}",
    ".fli-bar-search div{width:100%;max-width:560px;position:relative}",
    ".fli-bar-search input{width:100%;height:36px;border-radius:8px;border:1px solid #8DA0B5;background:#24405F;color:#FFFFFF;padding:0 48px 0 32px;font:inherit;font-size:14px}",
    ".fli-bar-search input:hover{border-color:#C9D4E0}",
    ".fli-bar-search input:active{border-color:#C9D4E0}",
    ".fli-bar-search input:disabled{opacity:.55;cursor:not-allowed}",
    ".fli-bar-search input::placeholder{color:#C9D4E0}",
    ".fli-bar-search input:focus{background:#FFFFFF;color:#142C47}",
    ".fli-bar-search input:focus::placeholder{color:#5C5C5C}",
    ".fli-bar-search svg{position:absolute;left:10px;top:9px;width:18px;height:18px;color:#C9D4E0;pointer-events:none}",
    ".fli-bar-kbd{position:absolute;right:8px;top:9px;font-size:12px;line-height:16px;border:1px solid #8DA0B5;border-radius:8px;padding:0 4px;color:#E6ECF2;background:#24405F;pointer-events:none}",
    ".fli-bar-search input:focus ~ .fli-bar-kbd{display:none}",
    ".fli-bar-sp{display:none;flex:1}",
    ".fli-bar-avatar{width:40px;height:40px;border-radius:50%;background:#5EC3E7;color:#142C47;font-weight:700;font-size:14px;border:0;display:grid;place-items:center;flex:none;margin-left:4px;cursor:pointer;font-family:inherit}",
    ".fli-bar-avatar:hover{background:#86D3EE}",
    ".fli-bar-avatar:active{background:#3FB0D9}",
    ".fli-bar-avatar:disabled{opacity:.55;cursor:not-allowed}",
    ".fli-bar-pop{position:absolute;top:48px;background:#FFFFFF;color:#142C47;border-radius:12px;box-shadow:0 10px 30px rgba(20,44,71,.25);padding:12px;width:min(340px,calc(100vw - 24px));z-index:1001}",
    ".fli-bar-pop[hidden]{display:none}",
    ".fli-bar-pop h2{font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#5C5C5C;margin:4px 8px 8px;font-weight:600}",
    ".fli-bar-apps{left:8px}",
    ".fli-bar-apps ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:4px}",
    ".fli-bar-apps a{display:flex;flex-direction:column;align-items:center;gap:8px;padding:8px 4px;border-radius:8px;color:#142C47;text-decoration:none;font-size:12px;line-height:16px;text-align:center}",
    ".fli-bar-apps a:hover{background:#F2F5F8}",
    ".fli-bar-apps a:active{background:#E3E8EE}",
    ".fli-bar-apps .fli-bar-all{grid-column:1/-1;flex-direction:row;justify-content:center;font-weight:600;color:#006B6F;font-size:14px}",
    ".fli-bar-apps p{margin:8px;font-size:14px;color:#5C5C5C}",
    ".fli-bar-user{right:12px}",
    ".fli-bar-user p{margin:4px 8px 12px;font-size:14px}",
    ".fli-bar-user small{display:block;color:#5C5C5C;font-size:12px;line-height:16px;margin-top:4px}",
    ".fli-bar-user a:hover{background:#F2F5F8}",
    ".fli-bar-user a:active{background:#E3E8EE}",
    ".fli-bar-user a{display:block;padding:8px;border-top:1px solid #E2E6EA;color:#006B6F;font-weight:600;text-decoration:none;font-size:14px}",
    ".fli-bar-mark{width:36px;height:36px;display:block}",
    ".fli-bar-menu[hidden],.fli-bar-msearch{display:none}",
    "@media (max-width:900px){.fli-bar-hub{display:none}}",
    "@media (max-width:700px){.fli-bar-search{display:none}.fli-bar-msearch{display:inline-grid}.fli-bar-sp{display:block}}"
  ].join("\n");

  // Official FLI vector logo: paths copied unchanged from the brand folder's assets/brand/logo/fli-logo.svg.
  // Recoloured for the dark bar per that folder's README (INTEGRITY in white); nothing redrawn.
  var LOGO =
    '<svg class="fli-bar-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 133.978 26.788" aria-hidden="true" focusable="false">' +
    '<g id="speed-lines" fill="#E0DFDE">' +
      '<path class="fli-logo__line" d="M32.197 18.443h0.551v1.469h-0.551Z"/>' +
      '<path class="fli-logo__line" d="M32.197 24.494h0.551v1.469h-0.551Z"/>' +
      '<path class="fli-logo__line" d="M0.000 24.497h32.746v0.897h-32.746Z"/>' +
      '<path class="fli-logo__line" d="M0.000 19.011h32.746v0.896h-32.746Z"/>' +
    '</g>' +
    '<g id="frontline" fill="#5EC3E7">' +
      '<path class="fli-logo__letter" data-letter="F" d="M0.044 0.145L8.886 0.145L8.886 2.806L3.408 2.806L3.408 5.614L8.888 5.614L8.888 8.297L3.432 8.297L3.432 13.903L0.044 13.903L0.044 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="R" d="M17.586 2.596L17.586 6.178L18.319 6.178C20.088 6.178 20.972 5.547 20.972 4.282C20.972 3.767 20.741 3.356 20.282 3.050C19.823 2.746 19.184 2.593 18.367 2.593L17.586 2.593L17.586 2.596M14.175 0.145L19.350 0.145C20.923 0.145 22.167 0.507 23.082 1.235C23.998 1.960 24.453 2.942 24.453 4.177C24.453 4.884 24.244 5.617 23.826 6.377C23.407 7.136 22.633 7.735 21.506 8.167L25.901 13.900L22.011 13.900L17.943 8.578L17.559 8.578L17.559 13.900L14.175 13.900L14.175 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="O" d="M37.374 2.741C36.058 2.720 34.998 3.117 34.192 3.936C33.387 4.752 32.984 5.807 32.984 7.101C32.984 8.323 33.395 9.338 34.216 10.141C35.038 10.944 36.074 11.346 37.328 11.346C38.644 11.346 39.707 10.949 40.518 10.157C41.329 9.365 41.732 8.318 41.732 7.018C41.732 5.740 41.334 4.712 40.542 3.939C39.745 3.160 38.690 2.762 37.374 2.741M29.451 7.018C29.451 4.986 30.218 3.308 31.754 1.984C33.290 0.660 35.111 0.000 37.216 0.000C39.543 0.000 41.471 0.665 42.994 1.995C44.516 3.326 45.279 5.007 45.279 7.040C45.279 9.059 44.524 10.734 43.018 12.069C41.509 13.403 39.611 14.069 37.323 14.069C35.033 14.069 33.148 13.406 31.668 12.079C30.192 10.750 29.451 9.064 29.451 7.018"/>' +
      '<path class="fli-logo__letter" data-letter="N" d="M60.943 0.145L64.256 0.145L64.256 13.903L60.959 13.903L53.777 4.997L53.777 13.903L50.388 13.903L50.388 0.145L53.736 0.145L60.943 8.989L60.943 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="T" d="M68.789 0.145L79.354 0.145L79.354 3.069L75.754 3.069L75.754 13.903L72.368 13.903L72.368 3.066L68.792 3.066L68.792 0.145L68.789 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="L" d="M84.128 0.145L87.490 0.145L87.490 10.936L92.121 10.936L92.121 13.900L84.128 13.900L84.128 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="I" d="M96.796 0.145h3.386v13.758h-3.386Z"/>' +
      '<path class="fli-logo__letter" data-letter="N" d="M116.165 0.145L119.478 0.145L119.478 13.903L116.178 13.903L108.996 4.997L108.996 13.903L105.610 13.903L105.610 0.145L108.958 0.145L116.165 8.989L116.165 0.145"/>' +
      '<path class="fli-logo__letter" data-letter="E" d="M125.112 0.145L133.954 0.145L133.954 2.870L128.498 2.870L128.498 5.647L133.954 5.647L133.954 8.329L128.498 8.329L128.498 11.178L133.954 11.178L133.954 13.903L125.112 13.903L125.112 0.145"/>' +
    '</g>' +
    '<g id="integrity" fill="#FFFFFF">' +
      '<path class="fli-logo__letter" data-letter="I" d="M32.748 17.675h3.329v9.005h-3.329Z"/>' +
      '<path class="fli-logo__letter" data-letter="N" d="M47.341 17.694L49.481 17.694L49.481 26.662L47.352 26.662L42.715 20.857L42.715 26.662L40.529 26.662L40.529 17.694L42.691 17.694L47.341 23.459L47.341 17.694"/>' +
      '<path class="fli-logo__letter" data-letter="T" d="M54.778 17.694L61.598 17.694L61.598 19.600L59.273 19.600L59.273 26.662L57.087 26.662L57.087 19.600L54.778 19.600L54.778 17.694"/>' +
      '<path class="fli-logo__letter" data-letter="E" d="M67.016 17.694L72.722 17.694L72.722 19.469L69.202 19.469L69.202 21.278L72.722 21.278L72.722 23.026L69.202 23.026L69.202 24.884L72.722 24.884L72.722 26.659L67.016 26.659L67.016 17.694"/>' +
      '<path class="fli-logo__letter" data-letter="G" d="M87.149 19.640L85.696 20.843C85.393 20.378 85.017 20.032 84.569 19.801C84.119 19.570 83.653 19.457 83.164 19.457C82.372 19.457 81.682 19.723 81.100 20.258C80.514 20.789 80.224 21.418 80.224 22.142C80.224 22.913 80.517 23.563 81.100 24.100C81.685 24.634 82.388 24.903 83.213 24.903C83.660 24.903 84.091 24.803 84.507 24.602C84.920 24.401 85.253 24.025 85.506 23.474L83.104 23.474L83.104 21.726L87.785 21.726L87.785 22.886C87.785 23.482 87.554 24.124 87.090 24.809C86.625 25.493 86.016 25.995 85.259 26.312C84.502 26.629 83.736 26.788 82.966 26.788C81.563 26.788 80.382 26.339 79.422 25.442C78.458 24.546 77.977 23.437 77.977 22.116C77.977 20.864 78.474 19.793 79.465 18.907C80.455 18.018 81.647 17.575 83.044 17.575C84.821 17.570 86.193 18.260 87.149 19.640"/>' +
      '<path class="fli-logo__letter" data-letter="R" d="M95.542 19.291L95.542 21.627L96.015 21.627C97.156 21.627 97.728 21.216 97.728 20.392C97.728 20.056 97.580 19.788 97.282 19.589C96.984 19.390 96.573 19.291 96.047 19.291L95.542 19.291M93.343 17.693L96.683 17.693C97.698 17.693 98.501 17.930 99.092 18.402C99.682 18.875 99.978 19.514 99.978 20.319C99.978 20.778 99.843 21.256 99.572 21.753C99.301 22.250 98.802 22.639 98.077 22.921L100.915 26.659L98.404 26.659L95.781 23.190L95.534 23.190L95.534 26.659L93.348 26.659L93.348 17.693L93.343 17.693"/>' +
      '<path class="fli-logo__letter" data-letter="I" d="M106.432 17.694h2.186v8.968h-2.186Z"/>' +
      '<path class="fli-logo__letter" data-letter="T" d="M113.907 17.694L120.727 17.694L120.727 19.600L118.402 19.600L118.402 26.662L116.216 26.662L116.216 19.600L113.907 19.600L113.907 17.694"/>' +
      '<path class="fli-logo__letter" data-letter="Y" d="M125.359 17.694L127.778 17.694L129.650 20.473L131.548 17.694L133.978 17.694L130.750 22.468L130.750 26.662L128.589 26.662L128.589 22.468L125.359 17.694"/>' +
    '</g>' +
    '</svg>';

  var ICON = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    waffle: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>'
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function lum(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return 0;
    var n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  /* Tool mark: rounded square in the tool's colour, slanted letter with speed lines (same family as the
     Rapid "R" tiles; not the Rapid artwork). Letter colour is whichever of white/navy contrasts more.
     PLACEHOLDER (Lewis, 2026-12-02: "they can be placehgolders for the moment"): replace with the real FLI
     logo artwork per tool when it arrives (D10 owner artwork). See docs/plan-fli-hub-mvp.md. */
  function mark(tool, cls) {
    var icon = tool.icon || {}, bg = /^#[0-9a-f]{6}$/i.test(icon.colour || "") ? icon.colour : "#5C5C5C";
    var L = lum(bg), fg = (1.05 / (L + 0.05)) >= ((L + 0.05) / (lum("#142C47") + 0.05)) ? "#FFFFFF" : "#142C47";
    var letter = esc(String(icon.letter || tool.name || "?").charAt(0).toUpperCase());
    return '<svg class="' + (cls || "") + '" viewBox="0 0 44 44" aria-hidden="true" focusable="false">' +
      '<rect width="44" height="44" rx="10" fill="' + bg + '"/>' +
      (bg.toUpperCase() === "#142C47" ? '<rect x="1" y="1" width="42" height="42" rx="9" fill="none" stroke="#5EC3E7" stroke-width="2"/>' : "") +
      // Speed lines start at x=8 and the letter is centred at x=26.5, so the artwork as a whole sits centred
      // in the tile with at least 6 units of padding (checked by `ui_check.py --icons`).
      '<g fill="' + fg + '" opacity=".55"><rect x="12" y="13" width="7" height="2.6" rx="1.3"/><rect x="10" y="19" width="7" height="2.6" rx="1.3"/><rect x="8" y="25" width="7" height="2.6" rx="1.3"/></g>' +
      '<text x="26.5" y="32" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="25" font-weight="900" font-style="italic" fill="' + fg + '">' + letter + "</text></svg>";
  }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }

  var bar, els = {};
  function build() {
    var st = document.createElement("style");
    st.setAttribute("data-fli-bar-style", "");
    st.textContent = CSS;
    document.head.appendChild(st);

    bar = document.createElement("nav");
    bar.className = "fli-bar";
    bar.setAttribute("data-fli-bar", "");
    bar.setAttribute("aria-label", "FLI platform");
    bar.innerHTML =
      '<button type="button" class="fli-bar-btn fli-bar-menu" aria-label="Open navigation" aria-expanded="false" hidden>' + ICON.menu + "</button>" +
      '<button type="button" class="fli-bar-btn fli-bar-appsbtn" aria-label="App switcher" aria-expanded="false" aria-controls="fli-bar-apps">' + ICON.waffle + "</button>" +
      '<a class="fli-bar-brand" href="' + hubUrl("#home") + '" aria-label="Frontline Integrity Hub, home">' +
        LOGO + '<span class="fli-bar-hub" aria-hidden="true">Hub</span></a>' +
      '<form class="fli-bar-search" role="search"><div>' + ICON.search +
        '<label for="fli-bar-q" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Search the Hub</label>' +
        '<input id="fli-bar-q" type="search" autocomplete="off" maxlength="200" placeholder="Search tools… or ask a question">' +
        '<span class="fli-bar-kbd" aria-hidden="true">Ctrl K</span></div></form>' +
      '<span class="fli-bar-sp"></span>' +
      '<button type="button" class="fli-bar-btn fli-bar-msearch" aria-label="Search">' + ICON.search + "</button>" +
      '<button type="button" class="fli-bar-btn fli-bar-bell" disabled aria-label="Notifications (arrive in Phase 2)" title="Notifications arrive in Phase 2">' + ICON.bell + "</button>" +
      '<button type="button" class="fli-bar-avatar" aria-label="Account" aria-expanded="false" aria-controls="fli-bar-user">?</button>' +
      '<div class="fli-bar-pop fli-bar-apps" id="fli-bar-apps" hidden><h2>Your tools</h2><ul></ul></div>' +
      '<div class="fli-bar-pop fli-bar-user" id="fli-bar-user" hidden><p class="fli-bar-who">Signed in</p>' +
        '<a href="' + hubUrl("#tools") + '">All tools</a><a href="' + (inHub() ? "" : hubOrigin) + '/.auth/logout">Sign out</a></div>';
    document.body.insertBefore(bar, document.body.firstChild);

    els.menu = bar.querySelector(".fli-bar-menu");
    els.apps = bar.querySelector(".fli-bar-appsbtn");
    els.appsPop = bar.querySelector(".fli-bar-apps");
    els.user = bar.querySelector(".fli-bar-avatar");
    els.userPop = bar.querySelector(".fli-bar-user");
    els.q = bar.querySelector("#fli-bar-q");

    els.apps.addEventListener("click", function () { toggle(els.appsPop, els.apps); });
    els.user.addEventListener("click", function () { toggle(els.userPop, els.user); });
    bar.querySelector(".fli-bar-search").addEventListener("submit", function (e) {
      e.preventDefault();
      openSearch(els.q.value.trim());
      els.q.blur();
    });
    bar.querySelector(".fli-bar-msearch").addEventListener("click", function () { openSearch(""); });
    document.addEventListener("click", function (e) {
      if (!e.target.closest || e.target.closest(".fli-bar-pop,.fli-bar-appsbtn,.fli-bar-avatar")) return;
      closeAll();
    });
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        closeAll();
        openSearch(null);
      } else if (e.key === "Escape") {
        /* UI rule R5: Escape closes a popover and returns focus to the button that opened it. */
        var back = !els.appsPop.hidden ? els.apps : !els.userPop.hidden ? els.user : null;
        closeAll();
        if (back) back.focus();
      }
    });
    /* UI rule R5: arrow keys move between the switcher's links; Enter opens the focused one natively. */
    els.appsPop.addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      var links = Array.prototype.slice.call(els.appsPop.querySelectorAll("a"));
      var i = links.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      links[Math.max(0, Math.min(links.length - 1, i + step))].focus();
    });
    renderApps(null);
  }

  function toggle(pop, btn) {
    var open = pop.hidden;
    closeAll();
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) { var f = pop.querySelector("a"); if (f) f.focus(); }
  }
  function closeAll() {
    [[els.appsPop, els.apps], [els.userPop, els.user]].forEach(function (p) {
      if (!p[0].hidden) { p[0].hidden = true; p[1].setAttribute("aria-expanded", "false"); }
    });
  }
  /* q === null: Ctrl+K. In the hub, the page shows its search view. In a tool, focus the bar's box if it is
     visible, otherwise go to the hub's search view. */
  function openSearch(q) {
    if (inHub()) {
      window.dispatchEvent(new CustomEvent("fli-bar:search", { detail: { q: q || "" } }));
      return;
    }
    if (q === null && els.q.offsetParent) { els.q.focus(); return; }
    location.href = hubUrl("#search" + (q ? "/" + encodeURIComponent(q) : ""));
  }

  function launchHref(t) { return t && t.launch && t.launch.url ? t.launch.url : hubUrl("#tools"); }
  function renderApps(tools) {
    var ul = els.appsPop.querySelector("ul"), h = "";
    if (tools) {
      var mine = tools.filter(function (t) { return t.available; });
      mine.forEach(function (t) {
        var desk = t.launch && t.launch.type === "desktop";
        h += '<li><a href="' + esc(launchHref(t)) + '"' + (desk ? "" : ' target="_blank" rel="noopener"') + ">" +
          mark(t, "fli-bar-mark") + esc(t.name) + "</a></li>";
      });
      if (!mine.length) h += '<li style="grid-column:1/-1"><p>No tools assigned to you yet.</p></li>';
    }
    h += '<li style="grid-column:1/-1"><a class="fli-bar-all" href="' + hubUrl("#tools") + '">All tools</a></li>';
    ul.innerHTML = h;
  }

  var api = {
    version: "1",
    setUser: function (me) {
      if (!me) return;
      els.user.textContent = initials(me.name);
      els.user.setAttribute("aria-label", "Account: " + (me.name || "signed in"));
      els.userPop.querySelector(".fli-bar-who").innerHTML = "<strong>" + esc(me.name) + "</strong><small>" +
        esc((me.roles || []).length + " hub role" + ((me.roles || []).length === 1 ? "" : "s")) + "</small>";
    },
    setTools: function (tools) { renderApps(tools || []); },
    setMenu: function (fn, controls) {
      els.menu.hidden = !fn;
      if (controls) els.menu.setAttribute("aria-controls", controls);
      els.menu.onclick = fn ? function () { fn(els.menu); } : null;
    },
    setMenuExpanded: function (open) { els.menu.setAttribute("aria-expanded", String(!!open)); },
    focusMenu: function () { els.menu.focus(); },
    mark: mark
  };

  function start() {
    build();
    window.FLIBar = api;
    window.dispatchEvent(new CustomEvent("fli-bar:ready"));
    if (!inHub()) {
      var get = function (p) {
        return fetch(hubOrigin + p, { credentials: "include" }).then(function (r) {
          if (!r.ok) throw new Error(p + " " + r.status);
          return r.json();
        });
      };
      get("/api/me").then(api.setUser).catch(function () {});
      get("/api/tools").then(function (d) { api.setTools(d.tools); }).catch(function () {});
    }
  }
  window.FLIBar = null;
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
