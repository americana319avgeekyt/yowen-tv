/* YOwen TV 3.0 guide rendering: two channels, live now/next from ET clock. */
(function () {
  "use strict";
  var C = window.YOwenCore;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var params = new URLSearchParams(location.search);
  var sim = C.parseSim(params.get("sim"));
  function nowSec() { return sim !== null ? sim : C.etSecondsOfDay(new Date()); }
  function guideRow(sched, num, call, name, logo) {
    var now = nowSec(), onAir = C.isOnAir(now);
    var upcoming = sched.guide.filter(function (g) {
      return (g.ends_s || g.start_s + 1800) > now; }).slice(0, 5);
    if (!onAir) upcoming = sched.guide.slice(0, 5);
    var times = upcoming.map(function (g) {
      return "<span>" + g.start_label.toUpperCase() + "</span>"; }).join("");
    var progs = upcoming.map(function (g, i) {
      var isNow = onAir && i === 0;
      return '<a class="prog' + (isNow ? " now" : "") + '" href="watch.html?ch=' + num + '">' +
        "<b>" + esc(g.title) + "</b><small>" + g.start_label.toUpperCase() + " ET · " +
        esc(g.rating || "") + (isNow ? " · ON NOW" : "") + "</small></a>"; }).join("");
    return '<div class="grow"><div class="chan"><span class="num">' + num + '</span>' +
      '<span class="call">' + call + "</span><small>" + name + "</small></div>" +
      '<div class="thumb"><img src="' + logo + '" alt="' + name + ' logo"></div>' +
      '<div class="blocks">' + progs + "</div></div>";
  }
  Promise.all([
    fetch("schedule.json?v=3.0.37-20261224&t="+Date.now(),{cache:"no-store"}).then(function (r) { return r.json(); }),
    fetch("hunt-schedule.json?v=3.0.37-20261224&t="+Date.now(),{cache:"no-store"}).then(function (r) { return r.json(); })
  ]).then(function (all) {
    var s = all[0], h = all[1], now = nowSec(), state = C.eventAt(s, now);
    var clock = document.getElementById("clock");
    if (clock) clock.textContent = s.date + " · " + C.fmtClock(now).toUpperCase() + " ET" +
      (sim !== null ? " (simulated)" : "");
    var hero = document.getElementById("hero-title");
    if (hero) hero.textContent = state.offAir
      ? "Off air for overnight maintenance — Christmas Day programming resumes 3:00 AM ET"
      : state.event.title;
    var heroMeta = document.getElementById("hero-meta");
    if (heroMeta) heroMeta.textContent = state.offAir
      ? "Live starts when ready · 1 YOWEN + 2 HUNT"
      : "1 YOWEN · started " + state.event.start_label.toUpperCase() + " ET" +
        (state.event.rating ? " · " + state.event.rating : "");
    var badge = document.getElementById("air-badge");
    if (badge) badge.textContent = state.offAir ? "● OFF AIR · ON DEMAND OPEN" : "● LIVE";
    var both = document.getElementById("guide-both");
    if (both) {
      var up = s.guide.filter(function (g) { return (g.ends_s || g.start_s + 1800) > now; }).slice(0, 5);
      if (!C.isOnAir(now)) up = s.guide.slice(0, 5);
      both.innerHTML = '<div class="ghead"><div>' + (C.isOnAir(now) ? "Today" : "Sign-on when ready") +
        '</div><div>Channel</div><div class="times">' +
        up.map(function (g) { return "<span>" + g.start_label.toUpperCase() + "</span>"; }).join("") +
        '</div></div>' +
        guideRow(s, 1, "YOWEN", "Main · Everything", "yowen-tv-logo.jpg") +
        guideRow(h, 2, "HUNT", "Hunting Masters", "logo-hunting-masters.jpg");
    }
    var hr = document.getElementById("hero-rating");
    if (hr && !state.offAir) hr.textContent = state.event.rating || "TV-G";
    var pc = document.getElementById("preview-cap");
    if (pc) pc.textContent = state.offAir ? "Off air · On Demand open" : state.event.title;
    function cards(el, sched, logo, ch) {
      if (!el) return;
      var list = sched.guide.filter(function (g) { return (g.ends_s || g.start_s + 1800) > now; }).slice(0, 2);
      if (!C.isOnAir(now)) list = sched.guide.slice(0, 2);
      el.innerHTML = list.map(function (g) {
        return '<a class="showcard" href="watch.html?ch=' + ch + '"><img src="' + logo +
          '" alt=""><b>' + esc(g.title) + '</b><small>' + g.start_label.toUpperCase() +
          ' ET · ' + esc(g.rating || "") + '</small></a>'; }).join("");
    }
    cards(document.getElementById("cards-main"), s, "yowen-tv-logo.jpg", 1);
    cards(document.getElementById("cards-hunt"), h, "logo-hunting-masters.jpg", 2);
    var full = document.getElementById("full-guide");
    if (full) {
      function rows(sched, label) {
        return "<h2>" + label + " — " + sched.date + "</h2><table>" +
          "<tr><th>Time (ET)</th><th>Program</th><th>Rating</th></tr>" +
          sched.guide.map(function (g) {
            var isNow = C.isOnAir(now) && now >= g.start_s &&
                        now < (g.ends_s || g.start_s + 1800);
            return "<tr" + (isNow ? ' class="now"' : "") + "><td>" +
              g.start_label + "</td><td><strong>" + esc(g.title) +
              "</strong></td><td>" + esc(g.rating || "") + "</td></tr>";
          }).join("") +
          '<tr><td>11:30 pm</td><td><strong>Off Air — On Demand unlocks</strong></td><td></td></tr></table>';
      }
      full.innerHTML = rows(s, "1 YOWEN · Main") + rows(h, "2 HUNT · Hunting Masters");
    }
    var meta = document.getElementById("sched-meta");
    if (meta) meta.textContent = "Broadcast day " + s.date +
      " · 3:00 AM–11:30 PM ET · bumper every :00/:30 (movies continuous) · " +
      "randomized daily schedule, same for every viewer · On Demand 11:30 PM–3:00 AM ET.";
  }).catch(function () {});
  document.querySelectorAll(".pill").forEach(function (p) {
    p.onclick = function () {
      document.querySelectorAll(".pill").forEach(function (x) {
        x.classList.remove("sel"); x.textContent = x.textContent.replace("✓ ", ""); });
      p.classList.add("sel"); p.textContent = "✓ " + p.textContent;
    };
  });
})();
