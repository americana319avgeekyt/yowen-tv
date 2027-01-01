package com.yowenstudios.yowentv;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

/**
 * YOwen TV for Amazon Fire TV — Milestone 001 foundation.
 * Native, dependency-free. Backend/source of truth is the existing YOwen TV
 * website (schedule.json / hunt-schedule.json / ondemand.json + same-origin
 * MP4 media). Two channels only: 1 YOWEN, 2 HUNT (Hunting Masters only).
 * Broadcast 3:00 AM-11:30 PM ET, wall-clock join; On Demand 11:30 PM-3:00 AM ET.
 */
public class MainActivity extends Activity {
    static final String BASE = "https://americana319avgeekyt.github.io/yowen-tv/";
    static final int NAVY = Color.rgb(7, 20, 38), PANEL = Color.rgb(13, 36, 63);
    static final int BLUE = Color.rgb(46, 163, 255), WHITE = Color.WHITE;
    static final int MUTED = Color.rgb(170, 195, 220), RED = Color.rgb(230, 40, 40);

    LinearLayout nav, content;
    TextView status;
    VideoView video;
    Handler handler = new Handler(Looper.getMainLooper());
    JSONObject schedule, huntSchedule, onDemand;
    int channel = 1;               // 1 YOWEN, 2 HUNT
    String screen = "Home";
    String playingAsset = null;
    Runnable tick;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setBackgroundColor(NAVY);
        nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.VERTICAL);
        nav.setPadding(28, 28, 28, 28);
        nav.setBackgroundColor(PANEL);
        TextView logo = text("YOwen TV", 34, WHITE, true);
        nav.addView(logo);
        nav.addView(text("WYOW 13 · Madawaska", 16, MUTED, false));
        String[] items = {"Home", "Live TV", "Guide", "Shows", "On Demand", "Movies & Specials", "Settings"};
        for (String item : items) nav.addView(navButton(item));
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(36, 28, 36, 28);
        root.addView(nav, new LinearLayout.LayoutParams(360, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(content, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        setContentView(root);
        loadData();
    }

    TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, 6, 0, 6);
        return t;
    }

    Button navButton(final String label) {
        Button btn = new Button(this);
        btn.setText(label); btn.setTextSize(20); btn.setTextColor(WHITE);
        btn.setGravity(Gravity.LEFT | Gravity.CENTER_VERTICAL);
        btn.setBackgroundColor(Color.TRANSPARENT);
        btn.setFocusable(true);
        btn.setOnFocusChangeListener((v, f) -> v.setBackgroundColor(f ? BLUE : Color.TRANSPARENT));
        btn.setOnClickListener(v -> show(label));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 84);
        lp.topMargin = 10; btn.setLayoutParams(lp);
        return btn;
    }

    Button card(String label, View.OnClickListener click) {
        Button btn = new Button(this);
        btn.setText(label); btn.setTextSize(22); btn.setTextColor(WHITE);
        btn.setGravity(Gravity.LEFT | Gravity.CENTER_VERTICAL);
        btn.setBackgroundColor(PANEL); btn.setFocusable(true);
        btn.setPadding(28, 20, 28, 20);
        btn.setOnFocusChangeListener((v, f) -> v.setBackgroundColor(f ? BLUE : PANEL));
        btn.setOnClickListener(click);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = 14; btn.setLayoutParams(lp);
        return btn;
    }

    void loadData() {
        status = text("Loading YOwen TV schedule…", 20, MUTED, false);
        content.removeAllViews(); content.addView(status);
        new Thread(() -> {
            try {
                schedule = fetchJson("schedule.json");
                huntSchedule = fetchJson("hunt-schedule.json");
                onDemand = fetchJson("ondemand.json");
                handler.post(() -> show("Home"));
            } catch (Exception e) {
                handler.post(() -> {
                    content.removeAllViews();
                    content.addView(text("Could not reach YOwen TV.", 28, WHITE, true));
                    content.addView(text("Check the Fire TV Wi-Fi connection, then press Select to retry.", 20, MUTED, false));
                    Button retry = card("Retry", v -> loadData());
                    content.addView(retry); retry.requestFocus();
                });
            }
        }).start();
    }

    JSONObject fetchJson(String name) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + name + "?t=" + System.currentTimeMillis()).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(20000);
        BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
        StringBuilder sb = new StringBuilder(); String line;
        while ((line = r.readLine()) != null) sb.append(line);
        r.close();
        return new JSONObject(sb.toString());
    }

    /** Seconds since midnight Eastern Time — the broadcast clock. */
    int nowEtSeconds() {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("America/New_York"));
        return cal.get(Calendar.HOUR_OF_DAY) * 3600 + cal.get(Calendar.MINUTE) * 60 + cal.get(Calendar.SECOND);
    }
    boolean onAir() { int s = nowEtSeconds(); return s >= 3 * 3600 && s < 23 * 3600 + 1800; }
    boolean odOpen() { return !onAir(); }

    JSONObject currentSchedule() { return channel == 1 ? schedule : huntSchedule; }

    JSONObject currentEvent(JSONObject sched) {
        if (sched == null) return null;
        JSONArray ev = sched.optJSONArray("events");
        if (ev == null) return null;
        int now = nowEtSeconds();
        for (int i = 0; i < ev.length(); i++) {
            JSONObject e = ev.optJSONObject(i);
            int start = e.optInt("start_s"), dur = e.optInt("duration");
            if (now >= start && now < start + dur) return e;
        }
        return null;
    }

    JSONObject currentGuide(JSONObject sched) {
        if (sched == null) return null;
        JSONArray g = sched.optJSONArray("guide");
        if (g == null) return null;
        int now = nowEtSeconds();
        for (int i = 0; i < g.length(); i++) {
            JSONObject e = g.optJSONObject(i);
            if (now >= e.optInt("start_s") && now < e.optInt("ends_s")) return e;
        }
        return null;
    }

    List<JSONObject> upcoming(JSONObject sched, int count) {
        List<JSONObject> out = new ArrayList<>();
        if (sched == null) return out;
        JSONArray g = sched.optJSONArray("guide");
        if (g == null) return out;
        int now = nowEtSeconds();
        for (int i = 0; i < g.length() && out.size() < count; i++) {
            JSONObject e = g.optJSONObject(i);
            if (e.optInt("ends_s") > now) out.add(e);
        }
        return out;
    }

    void show(String name) {
        screen = name;
        stopTick();
        content.removeAllViews();
        if ("Live TV".equals(name)) showLive();
        else if ("Guide".equals(name)) showGuide();
        else if ("On Demand".equals(name)) showOnDemand(false);
        else if ("Movies & Specials".equals(name)) showOnDemand(true);
        else if ("Shows".equals(name)) showShows();
        else if ("Settings".equals(name)) showSettings();
        else showHome();
    }

    void showHome() {
        content.addView(text("YOwen TV", 40, WHITE, true));
        if (!onAir()) {
            content.addView(text("OFF AIR — On Demand is open until 3:00 AM ET.", 24, BLUE, true));
        } else {
            JSONObject g = currentGuide(schedule);
            TextView live = text("● LIVE  ·  Channel 1 YOWEN", 20, RED, true);
            content.addView(live);
            content.addView(text(g != null ? g.optString("title") : "YOwen TV", 32, WHITE, true));
            if (g != null) content.addView(text(g.optString("start_label") + "  ·  " + g.optString("rating", ""), 20, MUTED, false));
        }
        content.addView(card("▶  Watch Channel 1 — YOWEN", v -> { channel = 1; show("Live TV"); }));
        content.addView(card("▶  Watch Channel 2 — HUNT (Hunting Masters)", v -> { channel = 2; show("Live TV"); }));
        content.addView(text("Coming Up — YOWEN", 24, WHITE, true));
        for (JSONObject e : upcoming(schedule, 4))
            content.addView(text(e.optString("start_label") + "   " + e.optString("title") + "   " + e.optString("rating", ""), 20, MUTED, false));
    }

    void showLive() {
        String chName = channel == 1 ? "Channel 1 · YOWEN" : "Channel 2 · HUNT";
        content.addView(text(chName + (onAir() ? "   ● LIVE" : "   OFF AIR"), 26, onAir() ? RED : MUTED, true));
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.BLACK);
        video = new VideoView(this);
        frame.addView(video, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        content.addView(frame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        final TextView nowText = text("", 22, WHITE, true);
        final TextView nextText = text("", 18, MUTED, false);
        content.addView(nowText); content.addView(nextText);
        LinearLayout row = new LinearLayout(this);
        row.addView(card(channel == 1 ? "Switch to Channel 2 HUNT" : "Switch to Channel 1 YOWEN",
            v -> { channel = channel == 1 ? 2 : 1; show("Live TV"); }));
        content.addView(row);
        video.setOnErrorListener((mp, what, extra) -> {
            nowText.setText("Playback error — retrying the live schedule…");
            playingAsset = null;
            handler.postDelayed(() -> playCurrent(nowText, nextText), 3000);
            return true;
        });
        video.setOnCompletionListener(mp -> { playingAsset = null; playCurrent(nowText, nextText); });
        playCurrent(nowText, nextText);
        tick = new Runnable() {
            @Override public void run() {
                if (!"Live TV".equals(screen)) return;
                playCurrent(nowText, nextText);   // re-sync to wall clock / next event
                handler.postDelayed(this, 5000);
            }
        };
        handler.postDelayed(tick, 5000);
    }

    /** Join the broadcast at the correct wall-clock position. Never invents a program. */
    void playCurrent(TextView nowText, TextView nextText) {
        if (video == null) return;
        if (!onAir()) {
            nowText.setText("YOwen TV is off air. On Demand is open 11:30 PM–3:00 AM ET.");
            nextText.setText("Sign-on 3:00 AM ET.");
            if (video.isPlaying()) video.stopPlayback();
            playingAsset = null;
            return;
        }
        JSONObject sched = currentSchedule();
        JSONObject ev = currentEvent(sched);
        JSONObject g = currentGuide(sched);
        if (g != null) nowText.setText(g.optString("title") + "  ·  " + g.optString("rating", ""));
        List<JSONObject> up = upcoming(sched, 2);
        nextText.setText(up.size() > 1 ? "Next: " + up.get(1).optString("start_label") + " " + up.get(1).optString("title") : "");
        if (ev == null) { nowText.setText("Please stand by…"); return; }
        String asset = ev.optString("asset", "");
        if (asset.isEmpty() || asset.equals(playingAsset)) return;
        playingAsset = asset;
        final int offsetMs = Math.max(0, (nowEtSeconds() - ev.optInt("start_s") + ev.optInt("asset_start_s", 0)) * 1000);
        video.setVideoURI(Uri.parse(BASE + asset));
        video.setOnPreparedListener(mp -> {
            mp.setLooping(ev.optBoolean("loop", false));
            if (offsetMs > 0) mp.seekTo(offsetMs);
            video.start();
        });
        video.requestFocus();
    }

    void showGuide() {
        content.addView(text("Program Guide — today (Eastern)", 32, WHITE, true));
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        addGuide(list, "Channel 1 · YOWEN", schedule);
        addGuide(list, "Channel 2 · HUNT", huntSchedule);
        scroll.addView(list);
        content.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    }

    void addGuide(LinearLayout list, String title, JSONObject sched) {
        list.addView(text(title, 26, BLUE, true));
        if (sched == null) { list.addView(text("Unavailable", 20, MUTED, false)); return; }
        JSONArray g = sched.optJSONArray("guide");
        int now = nowEtSeconds();
        for (int i = 0; g != null && i < g.length(); i++) {
            JSONObject e = g.optJSONObject(i);
            boolean current = now >= e.optInt("start_s") && now < e.optInt("ends_s");
            TextView t = text((current ? "▶ " : "   ") + e.optString("start_label") + "   "
                + e.optString("title") + "   " + e.optString("rating", ""),
                20, current ? WHITE : MUTED, current);
            if (current) t.setBackgroundColor(PANEL);
            list.addView(t);
        }
    }

    void showShows() {
        content.addView(text("Shows", 32, WHITE, true));
        if (onDemand == null) { content.addView(text("Catalog unavailable.", 20, MUTED, false)); return; }
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        JSONArray shows = onDemand.optJSONArray("shows");
        for (int i = 0; shows != null && i < shows.length(); i++) {
            JSONObject s = shows.optJSONObject(i);
            list.addView(card(s.optString("show") + "  ·  " + s.optString("rating", ""),
                v -> show("On Demand")));
        }
        scroll.addView(list);
        content.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    }

    void showOnDemand(boolean moviesOnly) {
        content.addView(text(moviesOnly ? "Movies & Specials" : "On Demand", 32, WHITE, true));
        if (!odOpen()) {
            // Existing bilingual lock screen — access window is never bypassed.
            content.addView(text("Désolé, mon chum! Mauvais temps!", 30, BLUE, true));
            content.addView(text("Sorry, bub! Wrong time!", 30, WHITE, true));
            content.addView(text("On Demand opens 11:30 PM–3:00 AM ET, after sign-off.", 20, MUTED, false));
            return;
        }
        if (onDemand == null) { content.addView(text("Catalog unavailable.", 20, MUTED, false)); return; }
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        JSONArray shows = onDemand.optJSONArray("shows");
        for (int i = 0; shows != null && i < shows.length(); i++) {
            JSONObject s = shows.optJSONObject(i);
            String name = s.optString("show");
            if (moviesOnly && !(name.contains("Movie") || name.contains("Special"))) continue;
            JSONArray eps = s.optJSONArray("episodes");
            list.addView(text(name + "  ·  " + s.optString("rating", ""), 24, BLUE, true));
            for (int j = 0; eps != null && j < eps.length(); j++) {
                JSONObject ep = eps.optJSONObject(j);
                final String asset = ep.optString("asset", "");
                list.addView(card("▶  " + ep.optString("episode") + "  ·  " + ep.optString("rating", ""),
                    v -> playOnDemand(name, ep.optString("episode"), asset)));
            }
        }
        scroll.addView(list);
        content.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    }

    void playOnDemand(String show, String episode, String asset) {
        if (!odOpen() || asset.isEmpty()) { show("On Demand"); return; }
        content.removeAllViews();
        content.addView(text(show + " — " + episode, 26, WHITE, true));
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.BLACK);
        video = new VideoView(this);
        frame.addView(video, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        content.addView(frame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        video.setVideoURI(Uri.parse(BASE + asset));
        video.setOnPreparedListener(MediaPlayer::start);
        video.requestFocus();
    }

    void showSettings() {
        content.addView(text("Settings", 32, WHITE, true));
        content.addView(text("YOwen TV for Fire TV · Milestone 001 · version 0.1.0", 20, MUTED, false));
        content.addView(text("Channels: 1 YOWEN · 2 HUNT (Hunting Masters only)", 20, MUTED, false));
        content.addView(text("Broadcast 3:00 AM–11:30 PM ET · On Demand 11:30 PM–3:00 AM ET", 20, MUTED, false));
        content.addView(text("Schedule source: americana319avgeekyt.github.io/yowen-tv", 20, MUTED, false));
        content.addView(card("Reload schedule", v -> loadData()));
    }

    void stopTick() { if (tick != null) handler.removeCallbacks(tick); tick = null; }

    @Override public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE && video != null) {
            if (video.isPlaying()) video.pause(); else video.start();
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK && !"Home".equals(screen)) {
            show("Home"); return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override protected void onPause() {
        super.onPause();
        stopTick();
        if (video != null && video.isPlaying()) video.pause();
        playingAsset = null; // re-join wall clock on return, never resume stale
    }
}
