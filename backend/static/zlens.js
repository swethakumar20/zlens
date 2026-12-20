/*!
 * zlens.js - the zLens tracking script.
 *
 * Installed on a website with ONE line:
 *   <script async src="https://<zlens-backend>/zlens.js" data-site="ZL-XXXXXXXX"></script>
 *
 * What it records (no names, emails or typed text - ever):
 *   pageview, page_leave (active time), scroll (max depth), click (position + element),
 *   rage_click, dead_click, mouse_move (sampled), form_start / form_submit / form_abandon,
 *   custom events (zlens.track), JavaScript errors, page load time, and an rrweb session replay
 *   with every input masked.
 *
 * Events are queued and sent in batches every 5 seconds and when the visitor leaves,
 * so tracking never slows the page down.
 */
(function () {
  "use strict";
  if (window.__zlensLoaded) return;
  window.__zlensLoaded = true;

  // ---------- 1. Configuration ----------
  var script = document.currentScript || document.querySelector("script[data-site]");
  var SITE = (script && script.getAttribute("data-site")) || window.ZLENS_SITE_ID;
  var HOST = window.ZLENS_HOST || (script && script.src ? new URL(script.src).origin : "");
  if (!SITE || !HOST) return;
  // Do not track the dashboard's heatmap preview, or visitors who opted out.
  if (/[?&]zlens_preview=1/.test(location.search)) return;
  try { if (localStorage.getItem("zl_optout") === "1") return; } catch (e) {}

  var SESSION_TIMEOUT = 30 * 60 * 1000;   // 30 minutes without activity = new visit
  var FLUSH_EVERY = 5000;
  var RRWEB_URL = "https://cdn.jsdelivr.net/npm/rrweb@1.1.3/dist/rrweb.min.js";

  // ---------- 2. Visitor and session IDs ----------
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "");
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }
  function store(key, value) {
    try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch (e) { return null; }
  }
  var visitorId = store("zl_vid") || uid();
  store("zl_vid", visitorId);

  function sessionId() {
    var now = Date.now(), raw = store("zl_sess"), s = null;
    try { s = raw ? JSON.parse(raw) : null; } catch (e) {}
    if (!s || now - s.last > SESSION_TIMEOUT) s = { id: uid(), last: now, isNew: true };
    s.last = now;
    store("zl_sess", JSON.stringify({ id: s.id, last: s.last }));
    return s.id;
  }
  var currentSession = sessionId();

  // ---------- 3. Queue and sending ----------
  var queue = [];
  function docSize() {
    var d = document.documentElement, b = document.body || d;
    return {
      w: Math.max(d.scrollWidth, b.scrollWidth, d.clientWidth),
      h: Math.max(d.scrollHeight, b.scrollHeight, d.clientHeight)
    };
  }
  // One readable name per page: "/courses.html" -> "/courses", "/index.html" -> "/"
  function cleanPath(p) {
    p = (p || "/").replace(/\.html?$/, "").replace(/\/index$/, "/");
    if (p.length > 1 && p.charAt(p.length - 1) === "/") p = p.slice(0, -1);
    return p || "/";
  }

  function push(type, data) {
    currentSession = sessionId();
    var e = { type: type, t: Date.now(), path: cleanPath(location.pathname) };
    for (var k in data) if (data[k] !== undefined && data[k] !== null) e[k] = data[k];
    queue.push(e);
    if (queue.length >= 100) flush();
  }

  function send(url, body, useBeacon) {
    var text = JSON.stringify(body);
    // text/plain avoids the extra CORS "preflight" request; the backend parses the JSON itself.
    if (useBeacon && navigator.sendBeacon && text.length < 60000) {
      return navigator.sendBeacon(url, new Blob([text], { type: "text/plain" }));
    }
    return fetch(url, { method: "POST", body: text, headers: { "Content-Type": "text/plain" },
                        keepalive: text.length < 60000, mode: "cors" }).catch(function () {});
  }

  var firstSent = false;
  function flush(leaving) {
    flushMoves();
    if (!queue.length) return;
    var batch = queue.splice(0, 500);
    var tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    var p = send(HOST + "/api/collect", {
      site: SITE, v: visitorId, s: currentSession, now: Date.now(), tz: tz,
      sw: window.screen ? screen.width : 0, events: batch
    }, leaving);
    if (!firstSent) {
      firstSent = true;
      if (p && p.then) p.then(startRecording); else startRecording();
    }
  }
  setInterval(function () { flush(false); flushRecording(false); }, FLUSH_EVERY);

  // ---------- 4. Page views, time on page, scroll depth ----------
  var page = null;   // the page currently being viewed
  function startPage() {
    var ref = page ? location.origin + page.path : document.referrer;
    page = { path: cleanPath(location.pathname), activeMs: 0, visibleSince: document.hidden ? null : Date.now(), maxScroll: 0 };
    push("pageview", { url: location.href.slice(0, 1000), title: document.title.slice(0, 300), ref: (ref || "").slice(0, 1000) });
    measureScroll();
    setTimeout(function () { flush(false); }, 800);   // first data arrives within a second (Realtime)
  }
  function activeTime() {
    if (!page) return 0;
    return page.activeMs + (page.visibleSince ? Date.now() - page.visibleSince : 0);
  }
  function endPage() {
    if (!page || page.leaveSent) return;
    page.leaveSent = true;
    push("scroll", { sp: Math.round(page.maxScroll), path: page.path });
    push("page_leave", { d: activeTime(), path: page.path });
    abandonForms(page.path);
  }
  function measureScroll() {
    if (!page) return;
    var size = docSize();
    var seen = (window.scrollY || window.pageYOffset || 0) + window.innerHeight;
    var pct = size.h > 0 ? Math.min(100, seen / size.h * 100) : 100;
    if (pct > page.maxScroll) page.maxScroll = pct;
  }
  var scrollTimer = null;
  window.addEventListener("scroll", function () {
    if (scrollTimer) return;
    scrollTimer = setTimeout(function () { scrollTimer = null; measureScroll(); }, 200);
  }, { passive: true });

  document.addEventListener("visibilitychange", function () {
    if (!page) return;
    if (document.hidden) {
      if (page.visibleSince) { page.activeMs += Date.now() - page.visibleSince; page.visibleSince = null; }
      // On phones the tab can be closed without "pagehide", so hidden is the last reliable moment.
      if (!page.leaveSent) {
        push("scroll", { sp: Math.round(page.maxScroll), path: page.path });
        push("page_leave", { d: page.activeMs, path: page.path });
        page.leaveSent = true;
      }
      flush(true); flushRecording(true);
    } else {
      page.visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", function () {
    endPage();
    flush(true); flushRecording(true);
  });

  // Single-page apps (React, etc.) change the URL without reloading: treat that as a new page view.
  function onRouteChange() {
    if (page && cleanPath(location.pathname) !== page.path) { endPage(); startPage(); }
  }
  ["pushState", "replaceState"].forEach(function (m) {
    var orig = history[m];
    history[m] = function () { var r = orig.apply(this, arguments); setTimeout(onRouteChange, 0); return r; };
  });
  window.addEventListener("popstate", onRouteChange);

  // ---------- 5. Clicks, rage clicks, dead clicks ----------
  var INTERACTIVE = "a,button,input,select,textarea,label,summary,[role=button],[role=link],[onclick],[data-zlens-event]";
  function describe(el) {
    if (!el || !el.tagName) return "";
    var s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    else if (el.classList && el.classList.length) s += "." + el.classList[0];
    return s.slice(0, 300);
  }
  // A plain name for what was clicked: the button/link text, or a form field's LABEL.
  // What people type into fields is never read.
  function visibleText(el) {
    if (!el) return "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) {
      var lab = (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.closest("label");
      var name = (lab && lab.textContent) || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || "";
      name = name.replace(/\s+/g, " ").trim().slice(0, 50);
      return name ? name + " (field)" : "";
    }
    return (el.getAttribute("aria-label") || el.innerText || el.textContent || el.getAttribute("alt") || el.getAttribute("title") || "")
      .replace(/\s+/g, " ").trim().slice(0, 80);
  }
  var recentClicks = [];
  document.addEventListener("click", function (ev) {
    var target = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target && ev.target.parentElement;
    if (!target) return;
    var size = docSize();
    var interactive = target.closest ? target.closest(INTERACTIVE) : null;
    var el = interactive || target;
    var data = {
      x: Math.round(ev.pageX / size.w * 10000) / 100,   // % of page width, so it works on any screen size
      y: Math.round(ev.pageY), pw: size.w, ph: size.h, el: describe(el), txt: visibleText(el)
    };
    push("click", data);

    // Custom event from HTML: <button data-zlens-event="enroll_click">
    if (interactive && interactive.getAttribute("data-zlens-event")) {
      push("custom", { name: interactive.getAttribute("data-zlens-event").slice(0, 120) });
    }
    // Dead click: clicked something that is not clickable and does not look clickable
    var cursor = "";
    try { cursor = getComputedStyle(target).cursor; } catch (e) {}
    if (!interactive && cursor !== "pointer") push("dead_click", data);

    // Rage click: 3 or more clicks within 1 second, within 30 px of each other
    var now = Date.now();
    recentClicks = recentClicks.filter(function (c) { return now - c.t < 1000; });
    recentClicks.push({ t: now, x: ev.pageX, y: ev.pageY });
    var near = recentClicks.filter(function (c) { return Math.abs(c.x - ev.pageX) < 30 && Math.abs(c.y - ev.pageY) < 30; });
    if (near.length === 3) push("rage_click", data);
  }, true);

  // ---------- 6. Mouse movement (sampled, for movement heatmaps) ----------
  var moves = [], lastMove = 0;
  document.addEventListener("mousemove", function (ev) {
    var now = Date.now();
    if (now - lastMove < 100 || moves.length >= 300) return;
    lastMove = now;
    var size = docSize();
    moves.push([Math.round(ev.pageX / size.w * 1000) / 10, Math.round(ev.pageY)]);
  }, { passive: true });
  function flushMoves() {
    if (moves.length >= 5) push("mouse_move", { props: { pts: moves.splice(0, moves.length) } });
  }

  // ---------- 7. Forms (names only - never values) ----------
  var forms = {};
  function formName(f) { return (f.id || f.getAttribute("name") || f.getAttribute("action") || "form").slice(0, 120); }
  document.addEventListener("focusin", function (ev) {
    var f = ev.target && ev.target.form;
    if (!f) return;
    var name = formName(f);
    if (!forms[name]) { forms[name] = { started: true, submitted: false, path: cleanPath(location.pathname) }; push("form_start", { name: name }); }
    forms[name].lastField = (ev.target.name || ev.target.id || ev.target.type || "").slice(0, 60);
  });
  document.addEventListener("submit", function (ev) {
    var name = formName(ev.target);
    if (forms[name]) forms[name].submitted = true;
    push("form_submit", { name: name });
    flush(true);
  }, true);
  function abandonForms(path) {
    for (var n in forms) {
      var f = forms[n];
      if (f.started && !f.submitted && !f.reported && f.path === path) {
        f.reported = true;
        push("form_abandon", { name: n, props: { last_field: f.lastField || "" }, path: path });
      }
    }
  }

  // ---------- 8. Errors and page speed ----------
  window.addEventListener("error", function (ev) {
    push("error", { name: String(ev.message || "Script error").slice(0, 120) });
  });
  window.addEventListener("load", function () {
    setTimeout(function () {
      try {
        var nav = performance.getEntriesByType("navigation")[0];
        if (nav && nav.loadEventEnd > 0) push("performance", { d: Math.round(nav.loadEventEnd) });
      } catch (e) {}
    }, 0);
  });

  // ---------- 9. Session replay (rrweb) ----------
  var rec = [], recSeq = 0, recording = false;
  function startRecording() {
    if (recording || window.zlensNoReplay) return;
    recording = true;
    var s = document.createElement("script");
    s.src = RRWEB_URL;
    s.async = true;
    s.onload = function () {
      if (!window.rrweb) return;
      window.rrweb.record({
        emit: function (e) { rec.push(e); },
        maskAllInputs: true,                           // typed text is never recorded
        sampling: { mousemove: 50, scroll: 150, input: "last" }
      });
    };
    document.head.appendChild(s);
  }
  function flushRecording(leaving) {
    if (!rec.length) return;
    var chunk = rec.splice(0, rec.length);
    send(HOST + "/api/collect/recording", { site: SITE, s: currentSession, seq: recSeq++, events: chunk }, leaving);
  }

  // ---------- 10. Public API ----------
  window.zlens = {
    track: function (name, props) { push("custom", { name: String(name).slice(0, 120), props: props || {} }); },
    flush: function () { flush(false); },
    optOut: function () { store("zl_optout", "1"); }
  };

  startPage();
})();
