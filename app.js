/* YOwen TV site rendering: home now-line, TV Schedule, Shows. */
(function () {
  "use strict";
  var C = window.YOwenCore;
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var params = new URLSearchParams(location.search);
  var sim = C.parseSim(params.get("sim"));
  function nowSec() { return sim !== null ? sim : C.etSecondsOfDay(new Date()); }

  fetch("schedule.json").then(function (r) { return r.json(); }).then(function (s) {
    var state = C.eventAt(s, nowSec());
    var nowLine = document.getElementById("now-line");
    if (nowLine) {
      nowLine.textContent = state.offAir
        ? "YOwen TV is off air for overnight maintenance. We return at 3:00 AM ET."
        : "Now on YOwen TV: " + state.event.title +
          (state.event.rating ? " (" + state.event.rating + ")" : "") +
          " · Next: " + (state.next ? state.next.title + " at " +
          state.next.start_label + " ET" : "sign-off");
      var badge = document.getElementById("air-badge");
      if (badge) {
        badge.textContent = state.offAir ? "● OFF AIR" : "● ON AIR";
        badge.className = "badge" + (state.offAir ? " off" : "");
      }
    }
    var meta = document.getElementById("sched-meta");
    if (meta) {
      meta.textContent = "Broadcast day " + s.date + " · 3:00 AM–11:30 PM ET · " +
        s.blocks.length + " blocks · bumper every :00/:30 · " +
        s.events.length + " scheduled events. Overnight maintenance 11:30 PM–3:00 AM.";
    }
    var table = document.getElementById("schedule-table");
    if (table && s.guide) {
      // One listing per program at block start; movies listed once,
      // continuous across blocks (no bumper interrupt, no segment repeats).
      var early = s.blocks.filter(function (b) { return b.start_min < 900; })
        .map(function (b) {
          return "<tr><td>" + b.start_label + "</td><td><strong>" +
            esc(b.headline) + "</strong></td><td></td></tr>";
        }).join("");
      var rows = early + s.guide.map(function (g) {
        var isNow = !state.offAir && state.event &&
                    state.event.title === g.title;
        return "<tr" + (isNow ? ' class="now"' : "") + "><td>" +
          g.start_label + "</td><td><strong>" + esc(g.title) +
          "</strong></td><td>" + esc(g.rating || "") + "</td></tr>";
      }).join("");
      table.innerHTML = "<table><tr><th>Time (ET)</th><th>Programming</th>" +
        "<th>Rating</th></tr>" + rows +
        '<tr><td>11:30 pm</td><td><strong>Off Air</strong><br>Overnight ' +
        "maintenance until 3:00 AM sign-on.</td><td></td></tr></table>";
    } else if (table) {
      var rows = s.blocks.map(function (b) {
        var progs = b.events.filter(function (e) {
          return e.type === "program" || e.type === "weather" || e.type === "ceremony";
        });
        var seen = {}, titles = [];
        progs.forEach(function (e) {
          var t = e.show ? e.show + (e.episode ? " — " + e.episode : "") : e.title;
          if (!seen[t]) { seen[t] = 1; titles.push(t); }
        });
        var ratings = [];
        progs.forEach(function (e) {
          if (e.rating && ratings.indexOf(e.rating) < 0) ratings.push(e.rating);
        });
        var isNow = !state.offAir && state.event &&
                    state.event.start_s >= b.start_min * 60 &&
                    state.event.start_s < b.start_min * 60 + 1800;
        return "<tr" + (isNow ? ' class="now"' : "") + "><td>" + b.start_label +
               "</td><td><strong>" + esc(b.headline) + "</strong><br>" +
               esc(titles.join(" · ")) + "</td><td>" +
               esc(ratings.join(", ")) + "</td></tr>";
      }).join("");
      table.innerHTML = "<table><tr><th>Time (ET)</th><th>Programming</th>" +
        "<th>Rating</th></tr>" + rows +
        '<tr><td>11:30 pm</td><td><strong>Off Air</strong><br>Overnight ' +
        "maintenance until 3:00 AM sign-on.</td><td></td></tr></table>";
    }
  }).catch(function () {});

  var grid = document.getElementById("shows-grid");
  if (grid) {
    fetch("catalog-site.json").then(function (r) { return r.json(); })
      .then(function (cat) {
        var order = ["Hunting Masters", "Owen Games", "American A319 Avgeek",
                     "YOwen Movies", "Owen Read Aloud",
                     "Bangor, Maine", "Blue and Zara"];
        var ratings = { "Hunting Masters": "TV-14 L", "Owen Games": "TV-G / TV-PG",
                        "American A319 Avgeek": "TV-G", "YOwen Movies": "TV-G / TV-PG",
                        "Owen Read Aloud": "TV-G",
                        "Bangor, Maine": "TV-MA",
                        "Blue and Zara": "TV-PG" };
        var notes = {
          "Hunting Masters": "YOwen Outdoors · evenings, primetime, overnight.",
          "Owen Games": "Daytime and afternoon blocks.",
          "American A319 Avgeek": "Long-form only, over 10 minutes — no Shorts. Morning and daytime.",
          "YOwen Movies": "Owen's movies in movie order, scheduled whole as units. My 2 Fun Days (Owen's 7th Movie) airs as the evening special; the rest rotate nightly.",
          "Owen Read Aloud": "Read-aloud episodes grouped by book, in episode order within each book; episodes over 10 minutes qualify for the channel.",
          "Bangor, Maine": "Nightly 10:30 PM plus 4:30 AM overnight encore, rating card first. Season 1 + finished Season 2 (E2 Bollywood, E3 The Police Raids the Mini House) rotate; S2E1 Demolition on I-395 is in production, not scheduled.",
          "Blue and Zara": "Trailer only until episodes are finished and approved."
        };
        grid.innerHTML = order.map(function (show) {
          var eps = cat.shows[show] || [];
          var inRot = eps.filter(function (e) { return e.in_today_rotation; }).length;
          return '<div class="card"><h3>' + esc(show) + "</h3><p>" +
            esc(notes[show]) + "</p><p class='muted'>" + eps.length +
            " title" + (eps.length === 1 ? "" : "s") + " in the library · " +
            inRot + " in today's rotation</p>" +
            '<span class="badge rating">' + ratings[show] + "</span></div>";
        }).join("") +
        '<div class="card"><h3>Acadia Weather + Weather in the NMW</h3>' +
        "<p>Acadia 7:05 AM (School Districts), 12:00 PM, 8:00 PM Outlook; " +
        "Weather in the NMW 3:00 PM; combined last airing 11:15 PM. Segment " +
        "video not produced yet; honest slate + live-desk link airs.</p>" +
        '<span class="badge rating">TV-G</span></div>';
        var meta = document.getElementById("shows-meta");
        if (meta) meta.textContent = "Library as of " + cat.date +
          ". Today's rotation is swapped nightly in the maintenance window.";
      }).catch(function () {});
  }
})();
