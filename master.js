/* YOwen TV Master Control — operator view.
   Controls drive Watch Live players in THIS browser/device only
   (BroadcastChannel + localStorage). They cannot reach other viewers;
   everyone else follows the shared ET schedule. Labelled honestly on-page. */
(function () {
  "use strict";
  var C = window.YOwenCore;
  var schedule = null;
  var channel = ("BroadcastChannel" in window)
    ? new BroadcastChannel("yowen-tv-control") : null;

  document.querySelectorAll("[data-cmd]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var cmd = btn.dataset.cmd;
      if (channel) channel.postMessage({ cmd: cmd, t: Date.now() });
      try {
        localStorage.setItem("yowen-tv-command",
          JSON.stringify({ cmd: cmd, t: Date.now() }));
      } catch (e) {}
      document.getElementById("mc-sent").textContent =
        "Sent " + cmd + " at " + new Date().toLocaleTimeString() +
        " — drives Watch Live tabs in this browser only.";
    });
  });

  function render() {
    if (!schedule) return;
    var sec = C.etSecondsOfDay(new Date());
    var state = C.eventAt(schedule, sec);
    document.getElementById("mc-preview").textContent = state.offAir
      ? "Overnight maintenance (3.0.36). Next: Christmas Day sign-on 3:00 AM ET — " +
        (state.next ? state.next.title : "")
      : (state.next ? state.next.title + " at " + state.next.start_label +
         " ET" + (state.next.rating ? " (" + state.next.rating + ")" : "")
         : "Sign-off / off air");
    var hb = null;
    try { hb = JSON.parse(localStorage.getItem("yowen-tv-heartbeat") || "null"); }
    catch (e) {}
    var prog = document.getElementById("mc-program");
    var health = document.getElementById("mc-health");
    if (hb && Date.now() - hb.t < 15000) {
      prog.textContent = hb.event + " · " + hb.type +
        (hb.rating ? " · " + hb.rating : "") + " · " + hb.et + " ET" +
        (hb.hold ? " · HELD (" + hb.hold + ")" : "");
      health.textContent = "Player heartbeat OK · src " + hb.src +
        " · currentTime " + hb.currentTime + "s · " +
        (hb.paused ? "paused" : "playing") + " · failures logged: " +
        hb.failures;
    } else {
      prog.textContent = "No live player heartbeat — open Watch Live in " +
        "another tab. Scheduled now: " +
        (state.offAir ? "OFF AIR" : state.event.title);
      health.textContent = "No heartbeat in the last 15 s. Schedule clock: " +
        C.fmtClock(sec) + " ET · " + (state.offAir ? "OFF AIR" : "ON AIR");
    }
    var rows = schedule.events.map(function (e) {
      var isNow = !state.offAir && state.event &&
                  e.event_id === state.event.event_id;
      return "<tr" + (isNow ? ' class="now"' : "") + "><td>" + e.start_label +
             "</td><td>" + e.type + "</td><td>" + e.title + "</td><td>" +
             (e.rating || "") + "</td><td>" + Math.round(e.duration) +
             "s</td></tr>";
    }).join("");
    document.getElementById("mc-playlist").innerHTML =
      "<table><tr><th>Time (ET)</th><th>Type</th><th>Event</th><th>Rating</th>" +
      "<th>Duration</th></tr>" + rows + "</table>";
    var log = [];
    try { log = JSON.parse(localStorage.getItem("yowen-tv-log") || "[]"); }
    catch (e) {}
    document.getElementById("mc-log").textContent = log.length
      ? log.slice(-60).map(function (e) {
          return e.et + " ET  " + e.kind + "  " + e.detail;
        }).join("\n")
      : "No log entries yet — open Watch Live in another tab.";
  }

  fetch("schedule.json").then(function (r) { return r.json(); })
    .then(function (s) { schedule = s; render(); setInterval(render, 2000); });
})();
