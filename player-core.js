/* YOwen TV 2.0 player core — pure schedule logic, shared by the Watch Live
   player, Master Control, and the Node test suite. Same-origin model: every
   viewer computes the same event from the ET wall clock and joins at the
   correct offset; the watchdog in player.js forces transitions so a program
   never "just keeps going" past its bumper (the v1 failure). */
(function (root) {
  "use strict";
  var ON_AIR_START = 10800;       // 3:00 AM ET delayed resume Dec 24
  var ON_AIR_END = 84120;             // 11:22 PM ET Dec 25 early sign-off (Owen, 3.0.40); overnight maintenance restores 11:30 PM
  var DELAYED = false; // 3.0.40 Owen Dec 24: delayed start, resume 3:00 AM ET

  function etSecondsOfDay(now) {
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", hour12: false,
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).formatToParts(now || new Date());
    var v = {};
    parts.forEach(function (p) { v[p.type] = parseInt(p.value, 10); });
    return (v.hour % 24) * 3600 + v.minute * 60 + v.second;
  }

  function parseSim(sim) { // "HH:MM" or "HH:MM:SS" ET, for preview/tests
    if (!sim) return null;
    var m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(sim);
    if (!m) return null;
    return (+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] || 0));
  }

  function isOnAir(sec) { return !DELAYED && sec >= ON_AIR_START && sec < ON_AIR_END; }

  function eventAt(schedule, sec) {
    if (!isOnAir(sec)) {
      return { offAir: true, event: null, next: schedule.events[0],
               offset: 0, endsIn: null,
               returnLabel: "when ready" };
    }
    var ev = schedule.events;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (sec >= e.start_s && sec < e.start_s + e.duration) {
        return { offAir: false, event: e, index: i,
                 next: ev[i + 1] || null,
                 offset: sec - e.start_s,
                 endsIn: e.start_s + e.duration - sec };
      }
    }
    return { offAir: true, event: null, next: ev[0], offset: 0,
             endsIn: null, returnLabel: "when ready" };
  }

  /* Join offset inside the asset file. Looping slates wrap; trimmed filler
     plays from its start and is cut by the watchdog at the block boundary. */
  function assetOffset(state, assetDuration) {
    if (!state.event) return 0;
    if (state.event.loop && assetDuration) return state.offset % assetDuration;
    var start = state.event.asset_start_s || 0;  // paused-at-bumper resume point
    return Math.min(start + state.offset,
                    Math.max(0, (assetDuration || start + state.offset + 1) - 0.25));
  }

  function isExternal(asset) {
    return /^(https?:)?\/\//i.test(asset || "");
  }

  /* Missing/external/excluded assets never air and never silently continue
     the previous program: resolve to the fallback slate, logged by caller. */
  function resolveAsset(event, exists) {
    var FALLBACK = "media/fallback-slate.mp4";
    if (!event) return { asset: "media/off-air.mp4", fallback: false };
    var blob = (event.title + " " + event.asset).toLowerCase();
    if (blob.indexOf("five-minute mayor") >= 0 || blob.indexOf("five minute mayor") >= 0) {
      return { asset: FALLBACK, fallback: true, reason: "excluded-asset" };
    }
    if (isExternal(event.asset)) {
      return { asset: FALLBACK, fallback: true, reason: "external-asset-rejected" };
    }
    if (exists && !exists(event.asset)) {
      return { asset: FALLBACK, fallback: true, reason: "missing-asset" };
    }
    return { asset: event.asset, fallback: false };
  }

  function fmtClock(sec) {
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    var ap = h < 12 ? "am" : "pm";
    return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + ap;
  }

  var api = { ON_AIR_START: ON_AIR_START, ON_AIR_END: ON_AIR_END, DELAYED: DELAYED,
              etSecondsOfDay: etSecondsOfDay, parseSim: parseSim,
              isOnAir: isOnAir, eventAt: eventAt, assetOffset: assetOffset,
              isExternal: isExternal, resolveAsset: resolveAsset,
              fmtClock: fmtClock };
  root.YOwenCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
