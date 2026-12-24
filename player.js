/* YOwen TV 3.0 Watch Live player (ch=1 YOWEN, ch=2 HUNT).
   Same-origin assets only, school-safe copy first/default, wall-clock join,
   preload next, transition watchdog (program stops, bumper takes over, next
   starts — even if 'ended' never fires), advancing-time verification,
   fallback slate on failure. Master Control commands arrive via
   BroadcastChannel/localStorage and drive THIS player only. */
(function () {
  "use strict";
  var C = window.YOwenCore;
  var video = document.getElementById("channel");
  var preloadEl = document.getElementById("preload-next");
  var params = new URLSearchParams(location.search);
  var simBase = C.parseSim(params.get("sim"));      // preview/test clock (ET)
  var simSpeed = parseFloat(params.get("speed") || "1");
  var simStartReal = Date.now();
  var schedule = null, current = null, watchdog = null, holdMode = null;
  var lastTime = -1, lastAdvanceCheck = Date.now(), failures = 0;
  var transitionToken = 0, loadRetries = {};

  function nowSec() {
    if (simBase !== null) {
      return (simBase + (Date.now() - simStartReal) / 1000 * simSpeed) % 86400;
    }
    return C.etSecondsOfDay(new Date());
  }
  function log(kind, detail) {
    var entry = { t: new Date().toISOString(), et: C.fmtClock(nowSec()),
                  kind: kind, detail: detail };
    try {
      var arr = JSON.parse(localStorage.getItem("yowen-tv-log") || "[]");
      arr.push(entry); arr = arr.slice(-200);
      localStorage.setItem("yowen-tv-log", JSON.stringify(arr));
    } catch (e) { /* private mode: log stays in console */ }
    if (window.console) console.log("[YOwen TV]", kind, detail);
  }
  function heartbeat(state) {
    try {
      localStorage.setItem("yowen-tv-heartbeat", JSON.stringify({
        t: Date.now(), et: C.fmtClock(nowSec()), offAir: state.offAir,
        event: state.event ? state.event.title : "OFF AIR",
        type: state.event ? state.event.type : "off-air",
        rating: state.event ? state.event.rating : null,
        currentTime: Math.round(video.currentTime * 10) / 10,
        paused: video.paused, hold: holdMode, failures: failures,
        src: video.currentSrc.split("/").pop()
      }));
    } catch (e) {}
  }

  function setText(id, txt) {
    var el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function playEvent(state, reason) {
    var token = ++transitionToken; // stale load handlers must never revert a bumper
    current = state;
    var resolved = C.resolveAsset(state.event, null);
    if (resolved.fallback) {
      log("alert_fallback", resolved.reason + " for " +
          (state.event ? state.event.title : "?") + " -> slate");
      failures++;
    }
    log("command_received", (state.event ? state.event.event_id : "OFF-AIR") +
        " via " + reason);
    var target = resolved.asset;
    var needSwap = !video.currentSrc.endsWith("/" + target) &&
                   !video.currentSrc.endsWith(target);
    function seekAndPlay() {
      if (token !== transitionToken) return; // superseded transition
      var off = C.assetOffset(state, video.duration);
      if (Math.abs(video.currentTime - off) > 1.5) {
        try { video.currentTime = off; } catch (e) {}
      }
      video.loop = !!(state.event && state.event.loop);
      if (!window.__yowenSoundOn) video.muted = true; // muted autoplay first (iOS)
      var p = video.play();
      if (p && p.catch) p.catch(function () {
        video.muted = true;
        video.play().catch(function () { showBigPlay(); });
      });
      setTimeout(function () { if (video.paused) showBigPlay(); }, 2500);
      log("output_switched", target + " @ " + Math.round(off) + "s");
      lastTime = -1; lastAdvanceCheck = Date.now();
    }
    if (needSwap) {
      video.pause(); // program stops NOW; bumper/next takes over, never keeps going
      video.src = target;
      var started = false;
      function onReady() {
        if (started || token !== transitionToken) return;
        started = true;
        video.removeEventListener("canplay", onReady);
        video.removeEventListener("loadedmetadata", onReady);
        log("asset_loaded", target);
        seekAndPlay();
        // iOS can drop a seek issued before data is ready and restart at 0;
        // verify the join offset actually stuck, re-seek once if not.
        setTimeout(function () {
          if (token !== transitionToken) return;
          var want = C.assetOffset(state, video.duration);
          if (want > 5 && video.currentTime < want - 3) {
            try { video.currentTime = want; } catch (e) {}
            log("join_reseek", target + " @ " + Math.round(want) + "s");
          }
        }, 1200);
      }
      video.addEventListener("canplay", onReady);
      video.addEventListener("loadedmetadata", onReady);
      video.load();
      // If the bumper/next asset never becomes ready, retry the wall-clock
      // event instead of sitting on the stopped program (max 2 retries).
      setTimeout(function () {
        if (started || token !== transitionToken || holdMode) return;
        var id = state.event ? state.event.event_id : "off-air";
        loadRetries[id] = (loadRetries[id] || 0) + 1;
        log("alert_load_timeout", target + " retry " + loadRetries[id]);
        if (loadRetries[id] <= 2) { current = null; sync("load-timeout"); }
      }, 5000);
    } else {
      seekAndPlay();
    }
    // Preload the next asset so the transition has no stall.
    /* Preload-next disabled Dec 23 2026: on iOS it competed with the
       main video for bandwidth/decode and the picture went black
       while audio kept playing. Transitions still watchdog-forced. */
    render(state);
    armWatchdog(state);
    heartbeat(state);
  }

  function armWatchdog(state) {
    clearTimeout(watchdog);
    if (holdMode || state.offAir || !state.event) {
      // Still re-check the clock so 3:00 AM sign-on / 11:30 PM sign-off happen.
      watchdog = setTimeout(function () { sync("clock-check"); }, 5000 / simSpeed);
      return;
    }
    var ms = Math.max(250, state.endsIn * 1000 / simSpeed);
    watchdog = setTimeout(function () {
      log("watchdog_transition", state.event.event_id + " ended on schedule; " +
          "forcing next event (program stops, bumper/next takes over)");
      sync("watchdog");
    }, ms);
  }

  function sync(reason) {
    if (!schedule || holdMode) return;
    var state = C.eventAt(schedule, nowSec());
    var same = current && !state.offAir && !current.offAir &&
               current.event && state.event &&
               current.event.event_id === state.event.event_id;
    if (same && reason === "clock-check") { armWatchdog(state); return; }
    playEvent(state, reason);
  }

  function render(state) {
    var badge = document.getElementById("air-badge");
    badge.textContent = state.offAir ? "● OFF AIR" : "● ON AIR";
    badge.className = "badge" + (state.offAir ? " off" : "");
    setText("clock", C.fmtClock(nowSec()) + " ET" +
            (simBase !== null ? " (simulated clock)" : ""));
    if (state.offAir) {
      setText("now-title", "YOwen TV — Broadcast Delayed");
      setText("now-meta", "Programming is delayed while downloads, encodes and uploads finish. We start when ready. On Demand is unlocked meanwhile — see the On Demand page.");
      setText("now-rating", "");
      setText("next-line", "Sign-on: when ready · " +
              (state.next ? state.next.title : ""));
    } else {
      var e = state.event;
      setText("now-title", e.title); setText("now-title2", e.title); setText("hero-rating", e.rating || "TV-G");
      setText("now-meta", (e.show || e.type) +
              (e.episode ? " · " + e.episode : "") +
              " · started " + e.start_label + " ET");
      setText("now-rating", e.rating || ""); var bug=document.getElementById("rating-bug"); if(bug){ if(e.rating){bug.textContent=e.rating;bug.style.display="block";} else bug.style.display="none"; }
      var nextProg = null;
      if (schedule && state.index !== undefined) {
        for (var j = state.index + 1; j < schedule.events.length; j++) {
          var ne = schedule.events[j];
          if (["program", "weather", "ceremony"].indexOf(ne.type) >= 0 &&
              ne.title !== e.title) { nextProg = ne; break; }
        }
      }
      setText("next-line", nextProg ?
        "Next: " + nextProg.title + " at " + nextProg.start_label + " ET" : "");
    }
    // Weather slots: honest slate + link to the live desk(s), same
    // github.io origin family. No forecast content is invented here.
    var ac = document.getElementById("acadia-link");
    if (state.event && state.event.type === "weather") {
      var links = "";
      if (state.event.show.indexOf("Acadia") >= 0)
        links += '<a href="../acadia-weather/">Acadia Weather live desk</a> ';
      if (state.event.show.indexOf("NMW") >= 0)
        links += '<a href="../weather-in-the-nmw/">Weather in the NMW live desk</a>';
      ac.innerHTML = '<p class="note">Live data only — never fake readings; ' +
        'a failed feed shows unavailable, never "no alerts". ' + links +
        ' (weather segment video is the next build).</p>';
    } else ac.innerHTML = "";
    var cer = document.getElementById("ceremony-text");
    if (state.event && state.event.type === "ceremony") {
      cer.innerHTML = '<div class="note"><h3>Sign-off announcement</h3><p>' +
        schedule.announcement_text.replace(/\n\n/g, "</p><p>") + "</p>" +
        (state.event.note ? "<p class='muted'>" + state.event.note + "</p>" : "") +
        "</div>";
    } else cer.innerHTML = "";
    // Upcoming list: next 8 guide listings (exact Dec 24 programs,
    // Junie/Holly included; guide ends_s keeps current listing first).
    var up = document.getElementById("upcoming");
    if (schedule && schedule.guide) {
      var upcoming = schedule.guide.filter(function (g) {
        return (g.ends_s || g.start_s + 1800) > nowSec();
      }).slice(0, 8);
      var rows = upcoming
        .map(function (g) {
          return "<tr><td>" + g.start_label + "</td><td>" + g.title +
                 "</td><td>" + (g.rating || "") + "</td></tr>";
        }).join("");
      up.innerHTML = "<table><tr><th>Time (ET)</th><th>Program</th><th>Rating</th></tr>" +
                     rows + "</table>";
    }
  }

  /* Advancing-time verification: if the picture freezes, fall back and resync
     instead of sitting at 0:00 (the Show Hub school failure). */
  setInterval(function () {
    if (!schedule || holdMode || video.paused) return;
    var t = video.currentTime;
    if (t > lastTime + 0.1) {
      lastTime = t; lastAdvanceCheck = Date.now();
      if (current) heartbeat(current);
    } else if (Date.now() - lastAdvanceCheck > 6000) {
      failures++;
      log("alert_stall", "currentTime not advancing (" + t + "s); fallback + resync");
      lastAdvanceCheck = Date.now();
      video.src = "media/fallback-slate.mp4";
      video.load();
      setTimeout(function () { sync("stall-recovery"); }, 1500);
    }
  }, 2000);
  setInterval(function () {  // clock + drift correction
    if (!schedule || holdMode) return;
    var state = C.eventAt(schedule, nowSec());
    if (!current || state.offAir !== current.offAir ||
        (state.event && current.event &&
         state.event.event_id !== current.event.event_id)) {
      sync("clock");
    } else {
      setText("clock", C.fmtClock(nowSec()) + " ET" +
              (simBase !== null ? " (simulated clock)" : ""));
      heartbeat(state);
    }
  }, 1000);
  video.addEventListener("ended", function () {
    if (!holdMode) sync("ended");
  });
  video.addEventListener("error", function () {
    if (holdMode || !schedule) return;
    failures++;
    var id = current && current.event ? current.event.event_id : "off-air";
    loadRetries[id] = (loadRetries[id] || 0) + 1;
    log("alert_media_error", video.currentSrc + " retry " + loadRetries[id]);
    if (loadRetries[id] <= 2) {
      current = null;
      setTimeout(function () { sync("error-recovery"); }, 500);
    } else {
      video.src = "media/fallback-slate.mp4";
      video.load(); video.play().catch(function () {});
      setTimeout(function () { sync("error-recovery"); }, 2000);
    }
  }, true);

  /* Master Control commands (this device's player only). */
  function command(cmd) {
    log("master_control", cmd);
    if (!schedule) return false;
    var state = C.eventAt(schedule, nowSec());
    if (cmd && cmd.indexOf("play-alert") === 0) {
      holdMode = "alert";
      var alertEvent = { event_id: "ALERT-NOW", type: "weather",
        title: "YOwen TV Weather Alert \u2014 Winter Weather Advisory",
        show: "Acadia Weather", episode: "NWS Caribou Winter Weather Advisory",
        rating: "TV-G", asset: "media/weather-alert-bulletin.mp4",
        duration: 150, asset_start_s: 0, loop: false, start_label: "now",
        note: "Not an official EAS activation. Source labelled." };
      playEvent({ offAir: false, event: alertEvent, next: state.event,
                  offset: 0, endsIn: 150, index: state.index },
                "master-play-alert");
      setText("air-badge", "\u25cf WEATHER ALERT");
      setTimeout(function () { holdMode = null; sync("alert-done"); },
                 150000 / simSpeed);
    } else if (cmd === "play-bumper") {
      holdMode = "bumper";
      var block = schedule.blocks.filter(function (b) {
        return nowSec() >= b.start_min * 60 && nowSec() < b.start_min * 60 + 1800;
      })[0] || schedule.blocks[0];
      playEvent({ offAir: false, event: block.events[0],
                  next: block.events[1], offset: 0,
                  endsIn: block.events[0].duration,
                  index: schedule.events.indexOf(block.events[0]) },
                "master-play-bumper");
      setTimeout(function () { holdMode = null; sync("bumper-done"); },
                 block.events[0].duration * 1000 / simSpeed);
    } else if (cmd === "play-next") {
      holdMode = null;
      if (state.next) {
        var idx = schedule.events.indexOf(state.next);
        playEvent({ offAir: false, event: state.next,
                    next: schedule.events[idx + 1] || null, offset: 0,
                    endsIn: state.next.duration, index: idx }, "master-play-next");
        holdMode = "next";  // hold this event until resume/watchdog of its end
        setTimeout(function () { holdMode = null; sync("next-done"); },
                   state.next.duration * 1000 / simSpeed);
      }
    } else if (cmd === "hold") {
      holdMode = "hold"; video.pause();
      setText("now-meta", "HELD by Master Control (this device only).");
    } else if (cmd === "resume" || cmd === "start-broadcast") {
      holdMode = null; sync("master-resume");
    } else if (cmd === "stop-broadcast" || cmd === "emergency-slate") {
      holdMode = cmd;
      video.src = cmd === "emergency-slate" ? "media/fallback-slate.mp4"
                                            : "media/off-air.mp4";
      video.loop = true; video.load(); video.play().catch(function () {});
      setText("now-title", cmd === "emergency-slate" ?
              "YOwen TV — Broadcast Delayed" : "YOwen TV is off air");
      setText("air-badge", "● OFF AIR");
    } else if (cmd === "restart-player") {
      holdMode = null; current = null; sync("master-restart");
    }
  }
  if ("BroadcastChannel" in window) {
    new BroadcastChannel("yowen-tv-control").onmessage = function (m) {
      if (m.data && m.data.cmd) command(m.data.cmd);
    };
  }
  window.addEventListener("storage", function (e) {
    if (e.key === "yowen-tv-command" && e.newValue) {
      try { command(JSON.parse(e.newValue).cmd); } catch (err) {}
    }
  });

  function showBigPlay() {
    var b = document.getElementById("big-play");
    if (b) b.style.display = "block";
  }
  function hideBigPlay() {
    var b = document.getElementById("big-play");
    if (b) b.style.display = "none";
  }
  video.addEventListener("playing", hideBigPlay);
  video.addEventListener("canplay", function () {
    if (video.paused && !holdMode) video.play().catch(function () {});
  });
  var bigPlay = document.getElementById("big-play");
  if (bigPlay) bigPlay.addEventListener("click", function () {
    window.__yowenSoundOn = true;
    video.muted = false; video.volume = 1;
    video.play().catch(function () {});
    hideBigPlay();
  });
  video.addEventListener("click", function () {
    if (video.paused) {
      window.__yowenSoundOn = true;
      video.muted = false; video.volume = 1;
      video.play().catch(function () {});
    }
  });
  document.getElementById("unmute").addEventListener("click", function () {
    window.__yowenSoundOn = true;
    video.muted = false; video.volume = 1;
    video.play().catch(function () {});
    hideBigPlay();
    this.textContent = "🔊 Sound on";
  });
  document.getElementById("fullscreen").addEventListener("click", function () {
    if (video.requestFullscreen) video.requestFullscreen();
  });

  /* Manual emergency override: same-origin override.json, polled. Publishing
     an active override is the control action (deploy lag applies); clearing
     it resumes the playlist. Local Master Control tab is immediate. */
  var overrideCmd = null;
  function pollOverride() {
    fetch("override.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (o) {
        var cmd = o && o.active ? o.command : null;
        if (cmd !== overrideCmd) {
          log("override_file", cmd || "cleared -> resume playlist");
          if (cmd) { if (command(cmd) !== false) overrideCmd = cmd; }
          else { overrideCmd = null; holdMode = null; sync("override-cleared"); }
        }
      }).catch(function () { /* no override file: normal schedule */ });
  }
  pollOverride();
  setInterval(pollOverride, 5000);

  fetch((params.get("ch")==="2"?"hunt-schedule.json":"schedule.json")+"?v=3.0.33-20261224&t="+Date.now(),{cache:"no-store"}).then(function (r) { return r.json(); })
    .then(function (s) {
      schedule = s;
      log("schedule_loaded", s.date + " · " + s.events.length + " events");
      sync("join");
    })
    .catch(function (err) {
      setText("now-title", "Schedule unavailable — please stand by.");
      video.src = "media/fallback-slate.mp4";
      video.loop = true; video.play().catch(function () {});
      log("alert_schedule", String(err));
    });
})();
