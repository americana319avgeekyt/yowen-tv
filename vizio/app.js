/* YOwen TV Vizio SmartCast foundation v0.1.0.
   Hosted HTML5 app (SmartCast has no installable package): schedule, guide,
   logos and media stream live from the existing YOwen TV website, so the
   nightly broadcast update reaches the TV with no app update.
   Chrome 72 floor (older SmartCast firmware): no optional chaining / ??. */
"use strict";
var BASE = "https://americana319avgeekyt.github.io/yowen-tv/";
var ON_AIR_START = 10800, ON_AIR_END = 84600; /* 3:00 AM-11:30 PM ET */
var state = { screen: "home", ch: 1, sched: {}, od: null, timer: null, curAsset: null };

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
function renderOD() {
  var sec = etSec();
  if (isOnAir(sec)) /* locked during broadcast: exact bilingual lock image */
    return '<img class="lockimg" src="' + BASE + 'ondemand-locked-exact.jpg" alt="Désolé, mon chum! Mauvais temps! Sorry, bub! Wrong time!">' +
      '<p class="note">On Demand unlocks 11:30 PM–3:00 AM ET.</p>';
  var html = header("On Demand", "On Demand", "Unlocked 11:30 PM–3:00 AM ET", "TV-G", false) + '<div class="cardrow">';
  var shows = (state.od && state.od.shows) || [];
  shows.slice(0, 8).forEach(function (s) {
    html += '<button class="showcard"><img src="' + BASE + 'yowen-tv-logo.jpg" alt=""><b>' +
      esc(s.title || s.name || "YOwen TV") + '</b><small>On Demand</small></button>';
  });
  return html + '</div>';
}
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
    html += '<div class="player-wrap"><video class="channel" id="channel" autoplay playsinline></video></div>' +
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
  var asset = st.event.asset || "";
  if (/^(https?:)?\/\//i.test(asset) || /five-minute mayor/i.test(asset + st.event.title)) asset = "media/fallback-slate.mp4";
  if (state.curAsset !== asset) {
    state.curAsset = asset;
    v.src = BASE + asset;
    v.addEventListener("loadedmetadata", function seek() {
      v.removeEventListener("loadedmetadata", seek);
      var off = (st.event.asset_start_s || 0) + st.offset;
      if (st.event.loop && v.duration) off = st.offset % v.duration;
      try { v.currentTime = Math.min(off, Math.max(0, (v.duration || off + 1) - 0.25)); } catch (e) {}
      v.play().catch(function () {});
    });
  }
  var t = document.getElementById("now-title"), m = document.getElementById("now-meta"),
      r = document.getElementById("now-rating"), n = document.getElementById("next-line");
  if (t) t.textContent = st.event.title || "";
  if (m) m.textContent = fmt(st.event.start_s) + " ET · " + (state.ch === 1 ? "1 YOWEN" : "2 HUNT");
  if (r) r.textContent = st.event.rating || "";
  if (n) n.textContent = st.next ? "Up next: " + (st.next.title || "") + " at " + fmt(st.next.start_s) + " ET" : "";
}
function render() {
  clearInterval(state.timer); state.curAsset = null;
  var el = document.getElementById("screen");
  el.innerHTML = state.screen === "live" ? renderLive() : state.screen === "guide" ? renderGuide() :
    state.screen === "shows" ? renderShows() : state.screen === "od" ? renderOD() : renderHome();
  document.querySelectorAll(".railbtn").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-screen") === state.screen);
  });
  bind();
  if (state.screen === "live") {
    playCurrent();
    state.timer = setInterval(playCurrent, 2000); /* watchdog: force bumper/next transitions */
  } else {
    state.timer = setInterval(function () { render(); }, 60000);
  }
  var first = el.querySelector("button"); if (first) first.focus();
}
function go(screen, ch) { state.screen = screen; if (ch) state.ch = parseInt(ch, 10); render(); }
function bind() {
  document.querySelectorAll("[data-go]").forEach(function (b) {
    b.onclick = function () { go(b.getAttribute("data-go"), b.getAttribute("data-ch")); };
  });
  var pp = document.getElementById("btn-playpause");
  if (pp) pp.onclick = togglePlay;
}
function togglePlay() { var v = document.getElementById("channel"); if (v) { v.paused ? v.play() : v.pause(); } }
/* Remote: arrows move focus spatially, Enter selects, Back returns home. */
document.addEventListener("keydown", function (e) {
  var k = e.keyCode;
  if (k === 8 || k === 27 || k === 461 || k === 10009) { e.preventDefault(); go("home"); return; }
  if (k === 415 || k === 19 || k === 179) { e.preventDefault(); togglePlay(); return; }
  if (k < 37 || k > 40) return;
  e.preventDefault();
  var items = Array.prototype.slice.call(document.querySelectorAll("button"));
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
  if (best) best.focus();
});
document.querySelectorAll(".railbtn").forEach(function (b) {
  b.onclick = function () { go(b.getAttribute("data-screen"), b.getAttribute("data-ch")); };
});
load().then(render).catch(function (err) {
  document.getElementById("screen").innerHTML =
    '<div class="err">YOwen TV could not load the live schedule. Check the TV internet connection and reopen the app.<br>' + esc(err && err.message) + '</div>';
});
