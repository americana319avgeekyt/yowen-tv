/* YOwen TV Vizio SmartCast foundation v0.1.1.
   Hosted HTML5 app (SmartCast has no installable package): schedule, guide,
   logos and media stream live from the existing YOwen TV website, so the
   nightly broadcast update reaches the TV with no app update.
   Chrome 72 floor (older SmartCast firmware): no optional chaining / ??.
   v0.1.1 fixes: focus no longer resets on the 60s refresh, live/OD autoplay
   falls back to muted playback with a Press-OK-for-sound overlay instead of
   silently staying paused, and On Demand cards actually browse + play. */
"use strict";
var BASE = "https://americana319avgeekyt.github.io/yowen-tv/";
var ON_AIR_START = 10800, ON_AIR_END = 84600; /* 3:00 AM-11:30 PM ET */
var state = { screen: "home", ch: 1, sched: {}, od: null, timer: null,
  curAsset: null, userPaused: false, odShow: -1, odEp: null };

function etSec(now) {
  var p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false,
    hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now || new Date());
  var v = {}; p.forEach(function (x) { v[x.type] = parseInt(x.value, 10); });
  return (v.hour % 24) * 3600 + v.minute * 60 + v.second;
}
function isOnAir(s) { return s >= ON_AIR_START && s < ON_AIR_END; }
function fmt(sec) { var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "am" : "pm"); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
  return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function safeAsset(asset, title) {
  asset = asset || "";
  if (/^(https?:)?\/\//i.test(asset) || /five-minute mayor/i.test(asset + (title || "")))
    return "media/fallback-slate.mp4";
  return asset;
}
function eventAt(schedule, sec) {
  if (!schedule || !isOnAir(sec)) return { offAir: true, event: null, next: schedule && schedule.events[0] };
  var ev = schedule.events;
  for (var i = 0; i < ev.length; i++) {
    if (sec >= ev[i].start_s && sec < ev[i].start_s + ev[i].duration)
      return { offAir: false, event: ev[i], index: i, next: ev[i + 1] || null, offset: sec - ev[i].start_s };
  }
  return { offAir: true, event: null, next: ev[0] };
}
function guideNow(schedule, sec) {
  var g = (schedule && schedule.guide) || [], cur = null, upcoming = [];
  for (var i = 0; i < g.length; i++) {
    if (sec >= g[i].start_s && sec < g[i].ends_s) cur = g[i];
    else if (g[i].start_s > sec && upcoming.length < 3) upcoming.push(g[i]);
  }
  return { cur: cur, upcoming: upcoming };
}
function load() {
  var bust = "?t=" + Date.now();
  return Promise.all([
    fetch(BASE + "schedule.json" + bust).then(function (r) { return r.json(); }),
    fetch(BASE + "hunt-schedule.json" + bust).then(function (r) { return r.json(); }),
    fetch(BASE + "ondemand.json" + bust).then(function (r) { return r.json(); }).catch(function () { return null; })
  ]).then(function (a) { state.sched[1] = a[0]; state.sched[2] = a[1]; state.od = a[2]; });
}

/* ---------- focus: stable identity so refreshes never reset it ---------- */
function focusKey(el) {
  if (!el || el === document.body) return null;
  if (el.id) return "id:" + el.id;
  var parts = [el.className || "",
    el.getAttribute && (el.getAttribute("data-go") || el.getAttribute("data-screen") || ""),
    el.getAttribute && (el.getAttribute("data-ch") || ""),
    el.getAttribute && (el.getAttribute("data-show") || ""),
    el.getAttribute && (el.getAttribute("data-ep") || ""),
    (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80)];
  return parts.join("|");
}
function focusables() {
  return Array.prototype.slice.call(document.querySelectorAll("button")).filter(function (b) {
    return !b.disabled && b.style.display !== "none";
  });
}
function restoreFocus(key) {
  if (key) {
    var items = focusables();
    for (var i = 0; i < items.length; i++)
      if (focusKey(items[i]) === key) { items[i].focus(); return true; }
  }
  return false;
}
function focusFirst() {
  var el = document.getElementById("screen");
  var pref = el.querySelector("#btn-playpause, #btn-odpp, .epcard, .odcard, .prog.now, button");
  if (pref) pref.focus();
}

/* ---------- autoplay: unmuted -> muted fallback -> Press OK overlay ---- */
function showUnlock(v, label, stealFocus) {
  var wrap = v.parentNode; if (!wrap) return;
  var btn = wrap.querySelector(".playoverlay");
  if (!btn) {
    btn = document.createElement("button");
    btn.className = "playoverlay";
    btn.onclick = function () { unlockPlay(v); };
    wrap.appendChild(btn);
  }
  btn.textContent = label;
  btn.style.display = "block";
  if (stealFocus) btn.focus();
}
function hideUnlock(v) {
  var wrap = v && v.parentNode, btn = wrap && wrap.querySelector(".playoverlay");
  if (btn) btn.style.display = "none";
}
function unlockPlay(v) {
  if (!v) return;
  state.userPaused = false;
  v.muted = false;
  var p = v.play();
  if (p && p.catch) p.catch(function () { /* stay on overlay */ });
  hideUnlock(v);
  var pp = document.getElementById(state.screen === "odplay" ? "btn-odpp" : "btn-playpause");
  if (pp) pp.focus();
}
function tryPlay(v, stealFocus) {
  if (!v || state.userPaused) return;
  v.muted = false;
  var p;
  try { p = v.play(); } catch (e) { p = null; }
  if (p && p.catch) {
    p.then(function () { hideUnlock(v); }).catch(function () {
      /* Autoplay with sound blocked (desktop / strict firmware): keep the
         picture moving muted and offer one OK press for sound. */
      v.muted = true;
      var p2;
      try { p2 = v.play(); } catch (e2) { p2 = null; }
      if (p2 && p2.catch) {
        p2.then(function () { showUnlock(v, "▶ Press OK for sound", stealFocus); })
          .catch(function () { showUnlock(v, "▶ Press OK to play", stealFocus); });
      } else {
        showUnlock(v, "▶ Press OK to play", stealFocus);
      }
    });
  }
}

/* ---------- rendering (website look, TV format) ---------- */
function header(kicker, title, meta, rating, live) {
  return '<header class="info"><div><div class="sub">' + esc(kicker) + '</div><h1>' + esc(title) +
    '</h1><div class="sub">' + esc(meta) + '</div><div class="badges"><span>' + esc(rating || "TV-G") +
    '</span><span>HD</span><span>NEW</span></div>' +
    '<p class="desc">3.0: Spectrum + Fubo look · Main + Hunting only · Randomized daily, same for every viewer.</p></div>' +
    '<div><div class="clock">' + fmt(etSec()) + ' ET</div>' +
    '<button class="preview" data-go="live" data-ch="1" style="margin-top:12px;background-image:linear-gradient(180deg,rgba(5,11,24,.05),rgba(5,11,24,.72)),url(' +
    BASE + 'yowen-tv-logo.jpg)"><span class="live">' + (live ? "● LIVE" : "OFF AIR") +
    '</span><b>YOwen TV</b><small>1 YOWEN · Main</small></button></div></header>';
}
function guideRow(ch, name, sub, logo) {
  var sec = etSec(), g = guideNow(state.sched[ch], sec), blocks = "";
  var items = (g.cur ? [g.cur] : []).concat(g.upcoming);
  items.forEach(function (p, i) {
    blocks += '<button class="prog' + (i === 0 && g.cur ? " now" : "") + '" data-go="live" data-ch="' + ch +
      '"><b>' + esc(p.title) + '</b><small>' + esc(p.start_label) + ' · ' + esc(p.rating || "") + '</small></button>';
  });
  return '<div class="grow"><div class="chan"><div class="num">' + ch + '</div><div class="call">' + name +
    '</div><small>' + sub + '</small></div><div class="thumb"><img src="' + BASE + logo + '" alt=""></div>' +
    '<div class="blocks">' + blocks + '</div></div>';
}
function renderHome() {
  var sec = etSec(), g1 = guideNow(state.sched[1], sec), g2 = guideNow(state.sched[2], sec);
  var cur = g1.cur;
  var html = header("Now on 1 YOWEN — Main", cur ? cur.title : "Off Air",
    cur ? cur.start_label + " ET · 1 YOWEN" : "On Demand 11:30 PM–3:00 AM ET",
    cur && cur.rating, !!cur);
  html += '<div class="pills"><button class="pill">Favorites</button><button class="pill">Recommended</button>' +
    '<button class="pill">Trending Channels</button><button class="pill">Just Added</button>' +
    '<button class="pill sel">✓ Entertainment</button><button class="pill">News</button><button class="pill">Lifestyle</button></div>';
  html += '<div class="guidewrap"><div class="ghead"><div>Channel</div><div></div><div>Now · Coming Up (ET)</div></div>' +
    guideRow(1, "YOWEN", "Main", "yowen-tv-logo.jpg") + guideRow(2, "HUNT", "Hunting Masters only", "logo-hunt.jpg") + '</div>';
  html += '<div class="cards2"><section><h2>On the Main Channel Tonight</h2><div class="cardrow">' +
    card(1, g1) + '</div></section><section><h2>Hunting Masters Channel</h2><div class="cardrow">' +
    card(2, g2) + '</div></section></div>';
  html += '<p class="note">Bangor, Games, Movies, News and Acadia Weather are programs on 1 YOWEN, not separate channels. ' +
    '2 HUNT is Hunting Masters only. Sign-off ceremony 11:20 PM, then On Demand unlocks 11:30 PM–3:00 AM ET.</p>' +
    '<footer>YOwen TV 3.0 · YOwen Studios · Madawaska, Maine · Broadcasting 3:00 AM–11:30 PM ET · ' +
    'On Demand 11:30 PM–3:00 AM ET · Free for every viewer<br>Your entertainment. Your channel.</footer>';
  return html;
}
function card(ch, g) {
  var items = (g.cur ? [g.cur] : []).concat(g.upcoming).slice(0, 2), out = "";
  items.forEach(function (p) {
    out += '<button class="showcard" data-go="live" data-ch="' + ch + '"><img src="' + BASE +
      (ch === 2 ? "logo-hunting-masters.jpg" : "yowen-tv-logo.jpg") + '" alt=""><b>' + esc(p.title) +
      '</b><small>' + esc(p.start_label) + ' ET · ' + esc(p.rating || "") + '</small></button>';
  });
  return out;
}
function renderGuide() {
  var sec = etSec(), html = header("Guide", "YOwen TV Guide", "1 YOWEN · 2 HUNT · Eastern Time", "TV-G", isOnAir(sec));
  [1, 2].forEach(function (ch) {
    html += '<h2>' + ch + (ch === 1 ? " YOWEN — Main" : " HUNT — Hunting Masters only") + '</h2><table>' +
      '<tr><th>Start (ET)</th><th>Program</th><th>Rating</th></tr>';
    ((state.sched[ch] || {}).guide || []).forEach(function (p) {
      var now = sec >= p.start_s && sec < p.ends_s;
      html += '<tr' + (now ? ' class="now"' : "") + '><td>' + esc(p.start_label) + '</td><td>' +
        esc(p.title) + '</td><td>' + esc(p.rating || "") + '</td></tr>';
    });
    html += '</table>';
  });
  return html;
}
function renderShows() {
  var sec = etSec(), html = header("Shows", "Shows · Movies & Specials", "Programs on 1 YOWEN · Hunting Masters on 2 HUNT", "TV-G", isOnAir(sec));
  html += '<div class="cards2"><section><h2>1 YOWEN</h2><div class="cardrow">' + card(1, guideNow(state.sched[1], sec)) +
    '</div></section><section><h2>2 HUNT</h2><div class="cardrow">' + card(2, guideNow(state.sched[2], sec)) + '</div></section></div>';
  return html;
}

/* ---------- On Demand: browse shows -> episodes -> play ---------- */
function odShows() { return (state.od && state.od.shows) || []; }
function odLocked() {
  return '<img class="lockimg" src="' + BASE + 'ondemand-locked-exact.jpg" alt="Désolé, mon chum! Mauvais temps! Sorry, bub! Wrong time!">' +
    '<p class="note">On Demand unlocks 11:30 PM–3:00 AM ET.</p>' +
    '<div class="controls"><button data-go="home">Home</button><button data-go="live" data-ch="1">Watch Live</button></div>';
}
function renderOD() {
  if (isOnAir(etSec())) return odLocked();
  var shows = odShows();
  if (state.odShow >= 0 && shows[state.odShow]) {
    var s = shows[state.odShow];
    var html = header("On Demand", s.show, (s.desc || "") + " · " + (s.rating || ""), s.rating, false) +
      '<div class="controls"><button id="btn-odback">← All Shows</button></div><div class="cardrow odgrid">';
    (s.episodes || []).forEach(function (ep, i) {
      html += '<button class="showcard epcard" data-ep="' + i + '"><img src="' + BASE +
        esc(ep.thumb || s.poster || "yowen-tv-logo.jpg") + '" alt=""><b>' + esc(ep.episode) +
        '</b><small>' + esc(ep.rating || s.rating || "") + ' · On Demand</small></button>';
    });
    return html + '</div>';
  }
  var out = header("On Demand", "On Demand", "Unlocked 11:30 PM–3:00 AM ET · Pick a show", "TV-G", false) +
    '<div class="cardrow odgrid">';
  shows.forEach(function (s, i) {
    out += '<button class="showcard odcard" data-show="' + i + '"><img src="' + BASE +
      esc(s.poster || s.logo || "yowen-tv-logo.jpg") + '" alt=""><b>' + esc(s.show) +
      '</b><small>' + esc(s.rating || "") + ' · ' + ((s.episodes || []).length) + ' episodes</small></button>';
  });
  return out + '</div>';
}
function odCurrent() {
  var s = odShows()[state.odShow];
  if (!s || !state.odEp) return null;
  var ep = (s.episodes || [])[state.odEp.ep];
  if (!ep) return null;
  var parts = ep.parts && ep.parts.length ? ep.parts : [ep.asset];
  return { show: s, ep: ep, parts: parts, part: state.odEp.part || 0,
    asset: safeAsset(parts[state.odEp.part || 0], s.show + " " + ep.episode) };
}
function renderODPlay() {
  if (isOnAir(etSec())) return odLocked();
  var cur = odCurrent();
  if (!cur) { state.screen = "od"; return renderOD(); }
  var html = header("On Demand", cur.show.show, cur.ep.episode +
      (cur.parts.length > 1 ? " · Part " + (cur.part + 1) + " of " + cur.parts.length : ""),
      cur.ep.rating || cur.show.rating, false);
  html += '<div class="player-wrap"><video class="channel" id="odvideo" autoplay playsinline preload="auto"></video></div>' +
    '<div class="controls"><button id="btn-odpp">Play / Pause</button>' +
    '<button id="btn-odnext">Next ▶</button><button id="btn-odeps">← Episodes</button></div>';
  return html;
}
function playOD() {
  var v = document.getElementById("odvideo"), cur = odCurrent();
  if (!v || !cur) return;
  state.userPaused = false;
  v.src = BASE + cur.asset;
  v.onended = function () { odAdvance(); };
  v.onerror = function () { showUnlock(v, "⚠ Could not load — press OK to retry", false); };
  tryPlay(v, true);
}
function odAdvance() {
  var cur = odCurrent(); if (!cur) return;
  if (cur.part + 1 < cur.parts.length) {
    state.odEp.part = cur.part + 1; render(); return;
  }
  var eps = cur.show.episodes || [];
  if (state.odEp.ep + 1 < eps.length) {
    state.odEp = { ep: state.odEp.ep + 1, part: 0 }; render(); return;
  }
  state.screen = "od"; state.odEp = null; render();
}

/* ---------- Live ---------- */
function renderLive() {
  var ch = state.ch, sec = etSec(), st = eventAt(state.sched[ch], sec);
  var g = guideNow(state.sched[ch], sec), cur = g.cur;
  var html = header("Watch Live", cur ? cur.title : "Off Air",
    (ch === 1 ? "1 YOWEN · Main" : "2 HUNT · Hunting Masters only") + " · Your entertainment. Your channel. · Madawaska, Maine",
    cur && cur.rating, !st.offAir);
  html += '<div class="nowbar"><span class="badge">' + (st.offAir ? "OFF AIR" : "● LIVE") +
    '</span><span class="muted">Same linear feed for every viewer — you join at the wall-clock point.</span></div>';
  if (st.offAir) {
    html += '<div class="err">Off air for overnight maintenance — programming resumes 3:00 AM ET. On Demand is open 11:30 PM–3:00 AM ET.</div>';
  } else {
    html += '<div class="player-wrap"><video class="channel" id="channel" autoplay playsinline preload="auto"></video></div>' +
      '<div class="nowbar"><div><strong id="now-title"></strong><div class="muted" id="now-meta"></div></div>' +
      '<span class="badge rating" id="now-rating"></span></div><p class="muted" id="next-line"></p>';
  }
  html += '<div class="controls"><button data-go="live" data-ch="1">1 YOWEN</button>' +
    '<button data-go="live" data-ch="2">2 HUNT</button><button id="btn-playpause">Play / Pause</button>' +
    '<button data-go="od">On Demand</button></div>';
  return html;
}
function playCurrent() {
  var v = document.getElementById("channel"); if (!v) return;
  var sec = etSec(), st = eventAt(state.sched[state.ch], sec);
  if (st.offAir || !st.event) { render(); return; }
  var asset = safeAsset(st.event.asset, st.event.title);
  if (state.curAsset !== asset) {
    state.curAsset = asset;
    v.src = BASE + asset;
    v.onerror = function () { showUnlock(v, "⚠ Could not load — press OK to retry", false); };
    v.addEventListener("loadedmetadata", function seek() {
      v.removeEventListener("loadedmetadata", seek);
      /* Recompute at metadata time so a slow load does not join late/early,
         and bail to the watchdog if the event rolled over meanwhile. */
      var now = eventAt(state.sched[state.ch], etSec());
      if (!now.event || safeAsset(now.event.asset, now.event.title) !== asset) { playCurrent(); return; }
      var off = (now.event.asset_start_s || 0) + now.offset;
      if (now.event.loop && v.duration) off = now.offset % v.duration;
      try { v.currentTime = Math.min(off, Math.max(0, (v.duration || off + 1) - 0.25)); } catch (e) {}
      tryPlay(v, true);
    });
  } else if (v.paused && !state.userPaused && v.readyState >= 2) {
    tryPlay(v, false); /* watchdog retry, never steals focus */
  }
  var t = document.getElementById("now-title"), m = document.getElementById("now-meta"),
      r = document.getElementById("now-rating"), n = document.getElementById("next-line");
  if (t) t.textContent = st.event.title || "";
  if (m) m.textContent = fmt(st.event.start_s) + " ET · " + (state.ch === 1 ? "1 YOWEN" : "2 HUNT");
  if (r) r.textContent = st.event.rating || "";
  if (n) n.textContent = st.next ? "Up next: " + (st.next.title || "") + " at " + fmt(st.next.start_s) + " ET" : "";
}

/* ---------- render / navigation ---------- */
function render(preserveFocus) {
  var key = preserveFocus ? focusKey(document.activeElement) : null;
  clearInterval(state.timer);
  if (!preserveFocus) { state.curAsset = null; state.userPaused = false; }
  var el = document.getElementById("screen");
  el.innerHTML = state.screen === "live" ? renderLive() : state.screen === "guide" ? renderGuide() :
    state.screen === "shows" ? renderShows() : state.screen === "od" ? renderOD() :
    state.screen === "odplay" ? renderODPlay() : renderHome();
  document.querySelectorAll(".railbtn").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-screen") === state.screen ||
      (state.screen === "odplay" && b.getAttribute("data-screen") === "od"));
  });
  bind();
  if (state.screen === "live") {
    if (!preserveFocus || !document.getElementById("channel")) playCurrent();
    state.timer = setInterval(playCurrent, 2000); /* watchdog: force bumper/next transitions */
  } else if (state.screen === "odplay") {
    if (!preserveFocus) playOD();
    state.timer = setInterval(function () {
      if (isOnAir(etSec())) { state.screen = "od"; state.odEp = null; render(); }
    }, 15000);
  } else {
    /* Refresh clock/guide every minute WITHOUT resetting focus or video. */
    state.timer = setInterval(function () { render(true); }, 60000);
  }
  if (!restoreFocus(key)) focusFirst();
}
function go(screen, ch) {
  state.screen = screen;
  if (ch) state.ch = parseInt(ch, 10);
  if (screen === "od") { state.odShow = -1; state.odEp = null; }
  render(false);
}
function bind() {
  document.querySelectorAll("[data-go]").forEach(function (b) {
    b.onclick = function () { go(b.getAttribute("data-go"), b.getAttribute("data-ch")); };
  });
  document.querySelectorAll("[data-show]").forEach(function (b) {
    b.onclick = function () { state.odShow = parseInt(b.getAttribute("data-show"), 10); render(false); };
  });
  document.querySelectorAll("[data-ep]").forEach(function (b) {
    b.onclick = function () {
      state.odEp = { ep: parseInt(b.getAttribute("data-ep"), 10), part: 0 };
      state.screen = "odplay"; render(false);
    };
  });
  var pp = document.getElementById("btn-playpause");
  if (pp) pp.onclick = togglePlay;
  var odp = document.getElementById("btn-odpp");
  if (odp) odp.onclick = togglePlay;
  var nx = document.getElementById("btn-odnext");
  if (nx) nx.onclick = odAdvance;
  var back = document.getElementById("btn-odback");
  if (back) back.onclick = function () { state.odShow = -1; render(false); };
  var eps = document.getElementById("btn-odeps");
  if (eps) eps.onclick = function () { state.screen = "od"; state.odEp = null; render(false); };
}
function activeVideo() {
  return document.getElementById("channel") || document.getElementById("odvideo");
}
function togglePlay() {
  var v = activeVideo(); if (!v) return;
  var overlay = v.parentNode && v.parentNode.querySelector(".playoverlay");
  if (overlay && overlay.style.display !== "none" && overlay.style.display !== "") { unlockPlay(v); return; }
  if (v.paused) { state.userPaused = false; tryPlay(v, false); }
  else { state.userPaused = true; v.pause(); }
}
function goBack() {
  if (state.screen === "odplay") { state.screen = "od"; state.odEp = null; render(false); }
  else if (state.screen === "od" && state.odShow >= 0) { state.odShow = -1; render(false); }
  else go("home");
}
/* Remote: arrows move focus spatially, Enter selects, Back steps back. */
document.addEventListener("keydown", function (e) {
  var k = e.keyCode;
  if (k === 8 || k === 27 || k === 461 || k === 10009) { e.preventDefault(); goBack(); return; }
  if (k === 415 || k === 19 || k === 179) { e.preventDefault(); togglePlay(); return; }
  if (k < 37 || k > 40) return;
  e.preventDefault();
  var items = focusables();
  var cur = document.activeElement, ci = items.indexOf(cur);
  if (ci < 0) { if (items[0]) items[0].focus(); return; }
  var r = cur.getBoundingClientRect(), best = null, bestScore = 1e18;
  items.forEach(function (el, i) {
    if (i === ci) return;
    var b = el.getBoundingClientRect(), dx = (b.left + b.width / 2) - (r.left + r.width / 2),
        dy = (b.top + b.height / 2) - (r.top + r.height / 2), ok = false, score;
    if (k === 37 && dx < -4) { ok = true; score = -dx + Math.abs(dy) * 3; }
    if (k === 39 && dx > 4) { ok = true; score = dx + Math.abs(dy) * 3; }
    if (k === 38 && dy < -4) { ok = true; score = -dy + Math.abs(dx) * 3; }
    if (k === 40 && dy > 4) { ok = true; score = dy + Math.abs(dx) * 3; }
    if (ok && score < bestScore) { bestScore = score; best = el; }
  });
  if (best) {
    best.focus();
    if (best.scrollIntoView) { try { best.scrollIntoView({ block: "nearest" }); } catch (err) {} }
  }
});
document.querySelectorAll(".railbtn").forEach(function (b) {
  b.onclick = function () { go(b.getAttribute("data-screen"), b.getAttribute("data-ch")); };
});
/* Exposed for automated tests; harmless on the TV. */
window.__yowen = { state: state, render: render, go: go, goBack: goBack,
  eventAt: eventAt, guideNow: guideNow, etSec: etSec, isOnAir: isOnAir,
  playCurrent: playCurrent, playOD: playOD, odAdvance: odAdvance, tryPlay: tryPlay };
load().then(function () { render(false); }).catch(function (err) {
  document.getElementById("screen").innerHTML =
    '<div class="err">YOwen TV could not load the live schedule. Check the TV internet connection and reopen the app.<br>' + esc(err && err.message) + '</div>';
});
