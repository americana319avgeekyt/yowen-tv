package com.yowenstudios.yowentv;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * YOwen TV for Amazon Fire TV.
 * The website, in TV format: same left icon rail, info header + preview,
 * category pills, combined two-channel guide grid, cards, note and footer
 * as americana319avgeekyt.github.io/yowen-tv (style.css palette/layout),
 * scaled to a 1920x1080 10-foot interface with remote focus.
 * Backend/source of truth is the existing website. Two channels only:
 * 1 YOWEN, 2 HUNT (Hunting Masters only). Broadcast 3:00 AM-11:30 PM ET,
 * wall-clock join; On Demand 11:30 PM-3:00 AM ET with bilingual lock.
 */
public class MainActivity extends Activity {
    static final String BASE = "https://americana319avgeekyt.github.io/yowen-tv/";
    // Exact website palette (style.css)
    static final int BG = 0xFF081426, RAIL = 0xFF0A1A30, BORDER = 0xFF1B355C;
    static final int INFO = 0xFF050B18, H1 = 0xFF7CC4FF, SUB = 0xFFC7D8EF;
    static final int MUTED = 0xFF9FB8D8, PILL = 0xFF16263F, PILLTX = 0xFFE6F0FD;
    static final int GUIDE = 0xFF0D1E38, PROG = 0xFF1A2F4F, PROGBD = 0xFF274A7A;
    static final int NOW = 0xFF0077CC, CYAN = 0xFF00C2FF, LIVE = 0xFFE50914;
    static final int RAILON = 0xFF12325E, NOTE = 0xFF7F9CC2, WHITE = Color.WHITE;
    static final int GROWBD = 0xFF162C4E, TIMESBD = 0xFF24456F;

    float u = 1f; // 1920-wide design unit
    int S(float v) { return Math.round(v * u); }

    LinearLayout rail, content;
    ScrollView scroller;
    VideoView video;
    Handler handler = new Handler(Looper.getMainLooper());
    JSONObject schedule, huntSchedule, onDemand;
    Bitmap logoYowen, logoHunt, lockImg;
    int channel = 1;
    String screen = "Home";
    String playingAsset = null;
    Runnable tick;

    // ---------- small view helpers ----------
    GradientDrawable box(int fill, int stroke, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill); d.setCornerRadius(S(radius));
        if (stroke != 0) d.setStroke(Math.max(1, S(1.5f)), stroke);
        return d;
    }
    TextView tx(String s, float size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextColor(color);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, S(size));
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLineSpacing(0, 1.15f);
        return t;
    }
    LinearLayout col() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    LinearLayout row() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.HORIZONTAL); return l; }
    LinearLayout.LayoutParams lp(int w, int h) { return new LinearLayout.LayoutParams(w, h); }
    LinearLayout.LayoutParams lpw(float weight) { return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, weight); }
    View spacer(int h) { View v = new View(this); v.setLayoutParams(lp(1, S(h))); return v; }
    View hline(int color) { View v = new View(this); v.setBackgroundColor(color); v.setLayoutParams(lp(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, S(1.5f)))); return v; }

    /** Focusable TV control: website colors, cyan focus ring like .prog.now. */
    TextView focusable(String label, float size, int fill, int stroke, int color,
                       boolean bold, float radius, View.OnClickListener click) {
        final TextView t = tx(label, size, color, bold);
        t.setFocusable(true); t.setClickable(true);
        t.setBackground(box(fill, stroke, radius));
        t.setOnFocusChangeListener((v, f) -> {
            t.setBackground(box(f ? NOW : fill, f ? CYAN : stroke, radius));
            t.setTextColor(f ? WHITE : color);
            v.setScaleX(f ? 1.02f : 1f); v.setScaleY(f ? 1.02f : 1f);
        });
        t.setOnClickListener(click);
        return t;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        u = getResources().getDisplayMetrics().widthPixels / 1920f;
        if (u <= 0) u = 1f;
        LinearLayout root = row();
        root.setBackgroundColor(BG);
        rail = col();
        rail.setBackgroundColor(RAIL);
        rail.setGravity(Gravity.CENTER_HORIZONTAL);
        rail.setPadding(0, S(28), 0, S(28));
        root.addView(rail, lp(S(118), ViewGroup.LayoutParams.MATCH_PARENT));
        View div = new View(this); div.setBackgroundColor(BORDER);
        root.addView(div, lp(Math.max(1, S(1.5f)), ViewGroup.LayoutParams.MATCH_PARENT));
        scroller = new ScrollView(this);
        scroller.setFillViewport(true);
        content = col();
        scroller.addView(content, new ScrollView.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(scroller, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        setContentView(root);
        buildRail();
        loadData();
    }

    // ---------- left icon rail (website .rail, exact order/labels) ----------
    void buildRail() {
        rail.removeAllViews();
        TextView dot = tx("Y", 34, WHITE, true);
        dot.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[]{CYAN, 0xFF0057B8});
        g.setShape(GradientDrawable.OVAL);
        dot.setBackground(g);
        rail.addView(dot, lp(S(58), S(58)));
        rail.addView(spacer(26));
        String[][] items = {{"Search","Guide"},{"Home","Home"},{"Guide","Guide"},
            {"Shows","Shows"},{"Sports","Live2"},{"Live","Live1"},
            {"On Demand","On Demand"},{"Movies","Movies"}};
        for (String[] it : items) {
            final String label = it[0], target = it[1];
            boolean on = (label.equals("Home") && screen.equals("Home"))
                || (label.equals("Guide") && screen.equals("Guide"))
                || (label.equals("Shows") && screen.equals("Shows"))
                || (label.equals("Live") && screen.equals("Live") && channel == 1)
                || (label.equals("Sports") && screen.equals("Live") && channel == 2)
                || (label.equals("On Demand") && screen.equals("On Demand"))
                || (label.equals("Movies") && screen.equals("Movies"));
            TextView a = focusable(label, label.length() > 6 ? 17 : 21,
                on ? RAILON : Color.TRANSPARENT, 0, on ? WHITE : MUTED, true, 12,
                v -> {
                    if (target.equals("Live1")) { channel = 1; show("Live"); }
                    else if (target.equals("Live2")) { channel = 2; show("Live"); }
                    else show(target);
                });
            a.setGravity(Gravity.CENTER);
            a.setPadding(S(4), 0, S(4), 0);
            LinearLayout.LayoutParams p = lp(S(96), S(72));
            p.bottomMargin = S(14);
            rail.addView(a, p);
        }
    }

    // ---------- data ----------
    void loadData() {
        content.removeAllViews();
        content.setPadding(S(44), S(40), S(44), S(40));
        content.addView(tx("Loading YOwen TV…", 30, MUTED, false));
        new Thread(() -> {
            try {
                schedule = fetchJson("schedule.json");
                huntSchedule = fetchJson("hunt-schedule.json");
                onDemand = fetchJson("ondemand.json");
                logoYowen = fetchBitmap("yowen-tv-logo.jpg");
                logoHunt = fetchBitmap("logo-hunting-masters.jpg");
                lockImg = fetchBitmap("ondemand-locked-exact.jpg");
                handler.post(() -> show(screen));
            } catch (Exception e) {
                handler.post(() -> {
                    content.removeAllViews();
                    content.addView(tx("Could not reach YOwen TV.", 40, WHITE, true));
                    content.addView(spacer(12));
                    content.addView(tx("Check the Fire TV Wi-Fi connection, then press Select to retry.", 26, MUTED, false));
                    content.addView(spacer(24));
                    TextView retry = focusable("Retry", 28, NOW, 0, WHITE, true, 999, v -> loadData());
                    retry.setGravity(Gravity.CENTER);
                    retry.setPadding(S(40), S(18), S(40), S(18));
                    content.addView(retry, lp(S(280), ViewGroup.LayoutParams.WRAP_CONTENT));
                    retry.requestFocus();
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
    Bitmap fetchBitmap(String name) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(BASE + name).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(20000);
            InputStream in = c.getInputStream();
            Bitmap bm = BitmapFactory.decodeStream(in);
            in.close();
            return bm;
        } catch (Exception e) { return null; }
    }

    int nowEtSeconds() {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("America/New_York"));
        return cal.get(Calendar.HOUR_OF_DAY) * 3600 + cal.get(Calendar.MINUTE) * 60 + cal.get(Calendar.SECOND);
    }
    boolean onAir() { int s = nowEtSeconds(); return s >= 3 * 3600 && s < 23 * 3600 + 1800; }
    boolean odOpen() { return !onAir(); }
    String clockLabel() {
        SimpleDateFormat f = new SimpleDateFormat("EEE MMM d · h:mm a", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
        String date = schedule != null ? schedule.optString("date", "") : "";
        return (date.isEmpty() ? "" : date + " · ") + f.format(new Date()).toUpperCase(Locale.US) + " ET";
    }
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
            if (!onAir() || e.optInt("ends_s") > now) out.add(e);
        }
        return out;
    }

    // ---------- shared website pieces ----------
    /** .info header: kicker / h1 / meta / badges / desc + clock + .preview */
    void infoHeader(String kicker, String title, String meta, String rating,
                    String desc, String previewCap, final int previewChannel) {
        LinearLayout info = row();
        info.setBackgroundColor(INFO);
        info.setPadding(S(44), S(34), S(44), S(28));
        LinearLayout left = col();
        left.addView(tx(kicker, 25, SUB, true));
        left.addView(spacer(4));
        TextView h1 = tx(title, 46, H1, true);
        left.addView(h1);
        left.addView(spacer(6));
        left.addView(tx(meta, 25, SUB, true));
        LinearLayout badges = row();
        badges.setPadding(0, S(16), 0, 0);
        for (String bd : new String[]{rating, "HD", "NEW"}) {
            if (bd == null || bd.isEmpty()) continue;
            TextView b = tx(bd, 20, 0xFFDFF1FF, true);
            b.setBackground(box(Color.TRANSPARENT, H1, 4));
            b.setPadding(S(12), S(4), S(12), S(4));
            LinearLayout.LayoutParams p = lp(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            p.rightMargin = S(12);
            badges.addView(b, p);
        }
        left.addView(badges);
        if (desc != null && !desc.isEmpty()) {
            TextView d = tx(desc, 24, MUTED, false);
            d.setPadding(0, S(16), S(30), 0);
            left.addView(d);
        }
        info.addView(left, lpw(1f));
        LinearLayout right = col();
        TextView clock = tx(clockLabel(), 23, SUB, true);
        clock.setGravity(Gravity.RIGHT);
        right.addView(clock);
        right.addView(spacer(14));
        FrameLayout preview = new FrameLayout(this);
        preview.setFocusable(true); preview.setClickable(true);
        if (logoYowen != null) preview.setBackground(new BitmapDrawable(getResources(), logoYowen));
        else preview.setBackground(box(GUIDE, BORDER, 10));
        preview.setOnFocusChangeListener((v, f) ->
            v.setForeground(f ? box(Color.TRANSPARENT, CYAN, 10) : null));
        preview.setOnClickListener(v -> { channel = previewChannel; show("Live"); });
        TextView live = tx(onAir() ? "● LIVE" : "● OFF AIR · ON DEMAND OPEN", 20, WHITE, true);
        live.setBackground(box(onAir() ? LIVE : 0xFF334155, 0, 6));
        live.setPadding(S(16), S(8), S(16), S(8));
        FrameLayout.LayoutParams lpLive = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpLive.leftMargin = S(22); lpLive.topMargin = S(22);
        preview.addView(live, lpLive);
        LinearLayout cap = col();
        cap.setPadding(S(28), 0, S(28), S(24));
        TextView capB = tx("YOwen TV", 46, WHITE, true);
        capB.setShadowLayer(S(6), 0, S(2), Color.BLACK);
        TextView capS = tx(previewCap, 23, 0xFFFFD6DE, false);
        capS.setShadowLayer(S(6), 0, S(2), Color.BLACK);
        cap.addView(capB); cap.addView(capS);
        FrameLayout.LayoutParams lpCap = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        preview.addView(cap, lpCap);
        right.addView(preview, lp(ViewGroup.LayoutParams.MATCH_PARENT, S(280)));
        info.addView(right, lp(S(660), ViewGroup.LayoutParams.WRAP_CONTENT));
        content.addView(info);
        content.addView(hline(BORDER));
    }

    void pills() {
        LinearLayout p = row();
        p.setPadding(S(44), S(30), S(44), S(24));
        String[] labels = {"Favorites", "Recommended", "Trending Channels", "Just Added",
            "✓ Entertainment", "News", "Lifestyle"};
        for (String label : labels) {
            boolean sel = label.startsWith("✓");
            TextView pill = focusable(label, 23, sel ? WHITE : PILL, 0,
                sel ? BG : PILLTX, true, 999, v -> {});
            pill.setGravity(Gravity.CENTER);
            pill.setPadding(S(30), S(16), S(30), S(16));
            LinearLayout.LayoutParams q = lp(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            q.rightMargin = S(16);
            p.addView(pill, q);
        }
        content.addView(p);
    }

    /** Combined guide grid (.guidewrap) — both channels, 5 blocks, now highlighted. */
    void guideGrid() {
        LinearLayout wrap = col();
        wrap.setBackground(box(GUIDE, BORDER, 12));
        wrap.setPadding(0, 0, 0, 0);
        List<JSONObject> up = upcoming(schedule, 5);
        LinearLayout head = row();
        head.setPadding(S(22), S(18), S(22), S(18));
        head.addView(tx(onAir() ? "Today" : "Sign-on when ready", 24, SUB, true), lp(S(230), ViewGroup.LayoutParams.WRAP_CONTENT));
        head.addView(tx("Channel", 24, SUB, true), lp(S(280), ViewGroup.LayoutParams.WRAP_CONTENT));
        for (JSONObject e : up) {
            TextView t = tx(e.optString("start_label").toUpperCase(Locale.US), 24, SUB, true);
            t.setPadding(S(22), 0, 0, 0);
            head.addView(t, lpw(1f));
        }
        wrap.addView(head);
        wrap.addView(hline(BORDER));
        wrap.addView(guideRow(schedule, 1, "YOWEN", "Main · Everything", logoYowen));
        wrap.addView(hline(GROWBD));
        wrap.addView(guideRow(huntSchedule, 2, "HUNT", "Hunting Masters", logoHunt));
        LinearLayout outer = col();
        outer.setPadding(S(44), 0, S(44), 0);
        outer.addView(wrap);
        content.addView(outer);
    }
    LinearLayout guideRow(JSONObject sched, final int num, String call, String name, Bitmap logo) {
        LinearLayout r = row();
        r.setPadding(S(22), S(16), S(22), S(16));
        LinearLayout chan = col();
        chan.addView(tx(String.valueOf(num), 32, WHITE, true));
        chan.addView(tx(call, 25, 0xFFDFF1FF, true));
        chan.addView(tx(name, 21, MUTED, false));
        r.addView(chan, lp(S(230), ViewGroup.LayoutParams.WRAP_CONTENT));
        ImageView thumb = new ImageView(this);
        thumb.setScaleType(ImageView.ScaleType.CENTER_CROP);
        thumb.setBackground(box(RAIL, 0, 8));
        if (logo != null) thumb.setImageBitmap(logo);
        LinearLayout.LayoutParams tp = lp(S(256), S(132));
        tp.rightMargin = S(24);
        r.addView(thumb, tp);
        List<JSONObject> up = upcoming(sched, 5);
        for (int i = 0; i < up.size(); i++) {
            JSONObject e = up.get(i);
            boolean isNow = onAir() && i == 0;
            String label = e.optString("title") + "\n"
                + e.optString("start_label").toUpperCase(Locale.US) + " ET · "
                + e.optString("rating", "") + (isNow ? " · ON NOW" : "");
            TextView prog = focusable(label, 23, isNow ? NOW : PROG,
                isNow ? CYAN : PROGBD, WHITE, false, 8,
                v -> { channel = num; show("Live"); });
            prog.setPadding(S(20), S(16), S(20), S(16));
            prog.setMaxLines(4);
            LinearLayout.LayoutParams pp = lpw(1f);
            pp.rightMargin = S(14);
            pp.height = S(132);
            r.addView(prog, pp);
        }
        return r;
    }

    void footer() {
        LinearLayout f = col();
        f.setPadding(S(44), S(26), S(44), S(40));
        f.addView(tx("YOwen TV 3.0 · YOwen Studios · Madawaska, Maine · Broadcasting 3:00 AM–11:30 PM ET · On Demand 11:30 PM–3:00 AM ET · Free for every viewer", 22, NOTE, false));
        f.addView(tx("Your entertainment. Your channel.", 22, NOTE, false));
        content.addView(f);
    }
    void note(String s) {
        TextView n = tx(s, 23, NOTE, false);
        n.setPadding(S(44), S(24), S(44), 0);
        content.addView(n);
    }

    // ---------- screens ----------
    void show(String name) {
        screen = name;
        stopTick();
        video = null;
        content.removeAllViews();
        content.setPadding(0, 0, 0, 0);
        buildRail();
        if (schedule == null) { loadData(); return; }
        if ("Live".equals(name)) showLive();
        else if ("Guide".equals(name)) showGuide();
        else if ("Shows".equals(name)) showShows();
        else if ("On Demand".equals(name)) showOnDemand(false);
        else if ("Movies".equals(name)) showOnDemand(true);
        else showHome();
        scroller.scrollTo(0, 0);
    }

    void heroInfo(String kicker) {
        JSONObject g = currentGuide(schedule);
        JSONObject ev = currentEvent(schedule);
        if (!onAir()) {
            infoHeader(kicker, "Off air for overnight maintenance — programming resumes 3:00 AM ET",
                "Live starts when ready · 1 YOWEN + 2 HUNT", "TV-G",
                "3.0: Spectrum + Fubo look · Main + Hunting only · Randomized daily, same for every viewer.",
                "Off air · On Demand open", 1);
        } else {
            String title = ev != null ? ev.optString("title") : (g != null ? g.optString("title") : "YOwen TV");
            String meta = "1 YOWEN · started " + (ev != null ? ev.optString("start_label").toUpperCase(Locale.US) : "")
                + " ET" + (ev != null && !ev.optString("rating", "").isEmpty() ? " · " + ev.optString("rating") : "");
            infoHeader(kicker, title, meta,
                ev != null ? ev.optString("rating", "TV-G") : "TV-G",
                "3.0: Spectrum + Fubo look · Main + Hunting only · Randomized daily, same for every viewer.",
                title, 1);
        }
    }

    void showHome() {
        heroInfo("Now on 1 YOWEN — Main");
        pills();
        guideGrid();
        // .cards2
        LinearLayout cards = row();
        cards.setPadding(S(44), S(30), S(44), 0);
        cards.addView(cardSection("On the Main Channel Tonight", schedule, logoYowen, 1), lpw(1f));
        View gap = new View(this); cards.addView(gap, lp(S(32), 1));
        cards.addView(cardSection("Hunting Masters Channel", huntSchedule, logoHunt, 2), lpw(1f));
        content.addView(cards);
        note("Bangor, Games, Movies, News and Acadia Weather are programs on 1 YOWEN, not separate channels. 2 HUNT is Hunting Masters only — every Hunting episode airs there. Bumpers every :00/:30; movies run continuous. Sign-off ceremony 11:20 PM, then On Demand unlocks 11:30 PM–3:00 AM ET.");
        footer();
    }
    LinearLayout cardSection(String heading, JSONObject sched, Bitmap logo, final int ch) {
        LinearLayout sec = col();
        sec.addView(tx(heading, 32, WHITE, true));
        sec.addView(spacer(16));
        LinearLayout r = row();
        for (JSONObject e : upcoming(sched, 2)) {
            LinearLayout card = col();
            card.setBackground(box(GUIDE, BORDER, 12));
            card.setFocusable(true); card.setClickable(true);
            card.setOnFocusChangeListener((v, f) ->
                card.setBackground(box(f ? NOW : GUIDE, f ? CYAN : BORDER, 12)));
            card.setOnClickListener(v -> { channel = ch; show("Live"); });
            ImageView img = new ImageView(this);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            img.setBackgroundColor(Color.BLACK);
            if (logo != null) img.setImageBitmap(logo);
            card.addView(img, lp(ViewGroup.LayoutParams.MATCH_PARENT, S(190)));
            TextView b = tx(e.optString("title"), 24, WHITE, true);
            b.setPadding(S(20), S(14), S(20), S(2)); b.setMaxLines(2);
            card.addView(b);
            TextView sm = tx(e.optString("start_label").toUpperCase(Locale.US) + " ET · " + e.optString("rating", ""), 21, MUTED, false);
            sm.setPadding(S(20), 0, S(20), S(18));
            card.addView(sm);
            LinearLayout.LayoutParams cp = lpw(1f);
            cp.rightMargin = S(20);
            r.addView(card, cp);
        }
        sec.addView(r);
        return sec;
    }

    void showGuide() {
        heroInfo("Now on 1 YOWEN — Main");
        pills();
        guideGrid();
        fullGuide(schedule, "1 YOWEN · Main");
        fullGuide(huntSchedule, "2 HUNT · Hunting Masters");
        note("One listing per program at block start. Movies continuous across blocks, bumper before and after only.");
        footer();
    }
    void fullGuide(JSONObject sched, String label) {
        LinearLayout sec = col();
        sec.setPadding(S(44), S(30), S(44), 0);
        sec.addView(tx(label + " — " + (sched != null ? sched.optString("date", "") : ""), 32, WHITE, true));
        sec.addView(spacer(16));
        LinearLayout table = col();
        table.setBackground(box(GUIDE, 0, 12));
        LinearLayout head = row();
        head.setPadding(S(22), S(18), S(22), S(18));
        head.addView(tx("Time (ET)", 24, SUB, true), lp(S(220), ViewGroup.LayoutParams.WRAP_CONTENT));
        head.addView(tx("Program", 24, SUB, true), lpw(1f));
        head.addView(tx("Rating", 24, SUB, true), lp(S(200), ViewGroup.LayoutParams.WRAP_CONTENT));
        table.addView(head);
        if (sched != null) {
            JSONArray g = sched.optJSONArray("guide");
            int now = nowEtSeconds();
            for (int i = 0; g != null && i < g.length(); i++) {
                JSONObject e = g.optJSONObject(i);
                boolean isNow = onAir() && now >= e.optInt("start_s") && now < e.optInt("ends_s");
                LinearLayout r = row();
                r.setPadding(S(22), S(16), S(22), S(16));
                if (isNow) r.setBackgroundColor(0x590077CC);
                r.addView(tx(e.optString("start_label"), 24, WHITE, isNow), lp(S(220), ViewGroup.LayoutParams.WRAP_CONTENT));
                r.addView(tx(e.optString("title"), 24, WHITE, true), lpw(1f));
                r.addView(tx(e.optString("rating", ""), 24, WHITE, isNow), lp(S(200), ViewGroup.LayoutParams.WRAP_CONTENT));
                table.addView(hline(GROWBD));
                table.addView(r);
            }
            LinearLayout off = row();
            off.setPadding(S(22), S(16), S(22), S(16));
            off.addView(tx("11:30 pm", 24, WHITE, false), lp(S(220), ViewGroup.LayoutParams.WRAP_CONTENT));
            off.addView(tx("Off Air — On Demand unlocks", 24, WHITE, true), lpw(1f));
            off.addView(tx("", 24, WHITE, false), lp(S(200), ViewGroup.LayoutParams.WRAP_CONTENT));
            table.addView(hline(GROWBD));
            table.addView(off);
        }
        sec.addView(table);
        content.addView(sec);
    }

    void showLive() {
        JSONObject sched = currentSchedule();
        JSONObject g = currentGuide(sched);
        String chLabel = channel == 1 ? "1 YOWEN" : "2 HUNT";
        infoHeader("Watch Live · " + chLabel,
            g != null ? g.optString("title") : "YOwen TV",
            "Your entertainment. Your channel. · Madawaska, Maine",
            g != null ? g.optString("rating", "TV-G") : "TV-G",
            "", chLabel + (channel == 1 ? " · Main" : " · Hunting Masters"), channel);
        LinearLayout body = col();
        body.setPadding(S(44), S(22), S(44), 0);
        LinearLayout nowbar = row();
        nowbar.setGravity(Gravity.CENTER_VERTICAL);
        TextView badge = tx(onAir() ? "● LIVE" : "● OFF AIR", 20, WHITE, true);
        badge.setBackground(box(onAir() ? LIVE : 0xFF334155, 0, 6));
        badge.setPadding(S(16), S(8), S(16), S(8));
        nowbar.addView(badge);
        TextView same = tx("   Same linear feed for every viewer — you join at the wall-clock point.", 23, MUTED, false);
        nowbar.addView(same);
        body.addView(nowbar);
        body.addView(spacer(18));
        FrameLayout frame = new FrameLayout(this);
        frame.setBackground(box(Color.BLACK, BORDER, 12));
        video = new VideoView(this);
        frame.addView(video, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        final TextView ratingBug = tx("", 22, WHITE, true);
        ratingBug.setBackground(box(0xA6000000, WHITE, 4));
        ratingBug.setPadding(S(14), S(4), S(14), S(4));
        FrameLayout.LayoutParams rb = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.RIGHT);
        rb.topMargin = S(16); rb.rightMargin = S(16);
        frame.addView(ratingBug, rb);
        body.addView(frame, lp(ViewGroup.LayoutParams.MATCH_PARENT, S(760)));
        body.addView(spacer(18));
        final TextView nowText = tx("Loading…", 30, WHITE, true);
        final TextView nowMeta = tx("", 23, MUTED, false);
        final TextView nextText = tx("", 23, MUTED, false);
        body.addView(nowText);
        body.addView(nowMeta);
        body.addView(spacer(8));
        body.addView(nextText);
        body.addView(spacer(20));
        LinearLayout controls = row();
        TextView ch1 = focusable("1 YOWEN", 26, NOW, 0, WHITE, true, 999,
            v -> { channel = 1; show("Live"); });
        ch1.setGravity(Gravity.CENTER); ch1.setPadding(S(40), S(18), S(40), S(18));
        TextView ch2 = focusable("2 HUNT", 26, NOW, 0, WHITE, true, 999,
            v -> { channel = 2; show("Live"); });
        ch2.setGravity(Gravity.CENTER); ch2.setPadding(S(40), S(18), S(40), S(18));
        TextView od = focusable("On Demand", 26, NOW, 0, WHITE, true, 999, v -> show("On Demand"));
        od.setGravity(Gravity.CENTER); od.setPadding(S(40), S(18), S(40), S(18));
        TextView pp = focusable("⏯ Play / Pause", 26, PILL, 0, PILLTX, true, 999, v -> {
            if (video != null) { if (video.isPlaying()) video.pause(); else video.start(); }
        });
        pp.setGravity(Gravity.CENTER); pp.setPadding(S(40), S(18), S(40), S(18));
        for (TextView c : new TextView[]{ch1, ch2, od, pp}) {
            LinearLayout.LayoutParams cp = lp(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            cp.rightMargin = S(18);
            controls.addView(c, cp);
        }
        body.addView(controls);
        body.addView(spacer(26));
        body.addView(tx("Coming up", 32, WHITE, true));
        body.addView(spacer(12));
        for (JSONObject e : upcoming(sched, 5)) {
            body.addView(tx(e.optString("start_label") + "   " + e.optString("title")
                + "   " + e.optString("rating", ""), 24, MUTED, false));
            body.addView(spacer(8));
        }
        content.addView(body);
        footer();
        video.setOnErrorListener((mp, what, extra) -> {
            nowText.setText("Playback error — retrying the live schedule…");
            playingAsset = null;
            handler.postDelayed(() -> playCurrent(nowText, nowMeta, nextText, ratingBug), 3000);
            return true;
        });
        video.setOnCompletionListener(mp -> { playingAsset = null; playCurrent(nowText, nowMeta, nextText, ratingBug); });
        playCurrent(nowText, nowMeta, nextText, ratingBug);
        tick = new Runnable() {
            @Override public void run() {
                if (!"Live".equals(screen)) return;
                playCurrent(nowText, nowMeta, nextText, ratingBug);
                handler.postDelayed(this, 5000);
            }
        };
        handler.postDelayed(tick, 5000);
        (channel == 1 ? ch1 : ch2).requestFocus();
    }

    /** Join the broadcast at the correct wall-clock position. Never invents a program. */
    void playCurrent(TextView nowText, TextView nowMeta, TextView nextText, TextView ratingBug) {
        if (video == null) return;
        if (!onAir()) {
            nowText.setText("YOwen TV is off air. On Demand is open 11:30 PM–3:00 AM ET.");
            nowMeta.setText("Sign-on 3:00 AM ET.");
            nextText.setText("");
            if (video.isPlaying()) video.stopPlayback();
            playingAsset = null;
            return;
        }
        JSONObject sched = currentSchedule();
        JSONObject ev = currentEvent(sched);
        JSONObject g = currentGuide(sched);
        if (g != null) {
            nowText.setText(g.optString("title"));
            nowMeta.setText(g.optString("start_label").toUpperCase(Locale.US) + " ET · " + g.optString("rating", ""));
            ratingBug.setText(g.optString("rating", ""));
        }
        List<JSONObject> up = upcoming(sched, 2);
        nextText.setText(up.size() > 1
            ? "Next: " + up.get(1).optString("start_label") + " " + up.get(1).optString("title") : "");
        if (ev == null) { nowText.setText("Please stand by…"); return; }
        String asset = ev.optString("asset", "");
        if (asset.isEmpty() || asset.equals(playingAsset)) return;
        playingAsset = asset;
        final int offsetMs = Math.max(0,
            (nowEtSeconds() - ev.optInt("start_s") + ev.optInt("asset_start_s", 0)) * 1000);
        video.setVideoURI(Uri.parse(BASE + asset));
        video.setOnPreparedListener(mp -> {
            mp.setLooping(ev.optBoolean("loop", false));
            if (offsetMs > 0) mp.seekTo(offsetMs);
            video.start();
        });
    }

    void showShows() {
        LinearLayout body = col();
        body.setPadding(S(44), S(36), S(44), 0);
        TextView brand = tx("YOwen TV", 44, WHITE, true);
        body.addView(brand);
        body.addView(tx("Your entertainment. Your channel. · Madawaska, Maine · A YOwen Studios network", 24, MUTED, false));
        body.addView(spacer(26));
        body.addView(tx("Shows", 52, WHITE, true));
        body.addView(spacer(10));
        if (onDemand != null) {
            JSONArray shows = onDemand.optJSONArray("shows");
            body.addView(tx((shows != null ? shows.length() : 0) + " series · On Demand 11:30 PM–3:00 AM ET", 24, MUTED, false));
            body.addView(spacer(22));
            LinearLayout grid = col();
            LinearLayout r = null;
            for (int i = 0; shows != null && i < shows.length(); i++) {
                if (i % 3 == 0) { r = row(); grid.addView(r); grid.addView(spacer(20)); }
                JSONObject s = shows.optJSONObject(i);
                JSONArray eps = s.optJSONArray("episodes");
                TextView card = focusable(s.optString("show") + "\n"
                    + (eps != null ? eps.length() : 0) + " episodes · " + s.optString("rating", ""),
                    26, GUIDE, BORDER, WHITE, true, 12, v -> show("On Demand"));
                card.setPadding(S(26), S(24), S(26), S(24));
                LinearLayout.LayoutParams cp = lpw(1f);
                cp.rightMargin = S(20); cp.height = S(150);
                r.addView(card, cp);
            }
            body.addView(grid);
        }
        body.addView(spacer(16));
        body.addView(tx("Programming divisions", 36, WHITE, true));
        body.addView(spacer(16));
        String[][] divs = {
            {"YOwen Entertainment", "Bangor, Maine and original television productions."},
            {"YOwen Outdoors", "Hunting Masters and outdoor programming."},
            {"YOwen Documentaries", "Hunting Masters and factual American A319 Avgeek programming for now; the division grows as finished productions are approved."},
            {"YOwen Specials", "Channel-made special episodes fitted to schedule needs — exact-length block fillers, holiday, sign-on/sign-off, weather, Bangor/Hunting specials. Plus premieres, trailers, and the nightly sign-off ceremony."}};
        LinearLayout grid2 = col();
        for (int i = 0; i < divs.length; i += 2) {
            LinearLayout r = row();
            for (int j = i; j < Math.min(i + 2, divs.length); j++) {
                LinearLayout card = col();
                card.setBackground(box(GUIDE, BORDER, 12));
                card.setPadding(S(26), S(24), S(26), S(24));
                card.addView(tx(divs[j][0], 28, WHITE, true));
                card.addView(spacer(8));
                card.addView(tx(divs[j][1], 23, MUTED, false));
                LinearLayout.LayoutParams cp = lpw(1f);
                cp.rightMargin = S(20);
                r.addView(card, cp);
            }
            grid2.addView(r);
            grid2.addView(spacer(20));
        }
        body.addView(grid2);
        content.addView(body);
        footer();
    }

    void showOnDemand(boolean moviesOnly) {
        if (!odOpen()) {
            // Existing bilingual lock screen, full-bleed like ondemand.html.
            FrameLayout lock = new FrameLayout(this);
            ImageView img = new ImageView(this);
            img.setScaleType(ImageView.ScaleType.FIT_CENTER);
            img.setBackgroundColor(0xFF030A1F);
            if (lockImg != null) img.setImageBitmap(lockImg);
            lock.addView(img, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            TextView back = focusable("← Back to Live TV", 24, 0xD9030A1F, H1, WHITE, true, 999,
                v -> show("Home"));
            back.setPadding(S(28), S(14), S(28), S(14));
            FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.LEFT);
            bp.leftMargin = S(28); bp.bottomMargin = S(28);
            lock.addView(back, bp);
            content.addView(lock, lp(ViewGroup.LayoutParams.MATCH_PARENT, S(980)));
            back.requestFocus();
            return;
        }
        LinearLayout body = col();
        body.setPadding(S(44), S(36), S(44), 0);
        body.addView(tx(moviesOnly ? "Movies and Specials" : "On Demand", 52, WHITE, true));
        body.addView(spacer(10));
        body.addView(tx("Open 11:30 PM–3:00 AM ET · locks at 3:00 AM sign-on", 24, MUTED, false));
        body.addView(spacer(24));
        if (onDemand != null) {
            JSONArray shows = onDemand.optJSONArray("shows");
            for (int i = 0; shows != null && i < shows.length(); i++) {
                JSONObject s = shows.optJSONObject(i);
                String name = s.optString("show");
                if (moviesOnly && !(name.contains("Movie") || name.contains("Special")
                        || name.contains("ACADIA"))) continue;
                body.addView(tx(name + "  ·  " + s.optString("rating", ""), 32, H1, true));
                body.addView(spacer(12));
                JSONArray eps = s.optJSONArray("episodes");
                for (int j = 0; eps != null && j < eps.length(); j++) {
                    JSONObject ep = eps.optJSONObject(j);
                    final String asset = ep.optString("asset", "");
                    final String epName = ep.optString("episode");
                    TextView card = focusable("▶  " + epName + "  ·  " + ep.optString("rating", ""),
                        26, GUIDE, BORDER, WHITE, false, 12,
                        v -> playOnDemand(name, epName, asset));
                    card.setPadding(S(26), S(20), S(26), S(20));
                    body.addView(card);
                    body.addView(spacer(12));
                }
                body.addView(spacer(18));
            }
        }
        content.addView(body);
        footer();
    }

    void playOnDemand(String show, String episode, String asset) {
        if (!odOpen() || asset.isEmpty()) { show("On Demand"); return; }
        screen = "On Demand";
        content.removeAllViews();
        LinearLayout body = col();
        body.setPadding(S(44), S(36), S(44), 0);
        body.addView(tx(show + " — " + episode, 36, WHITE, true));
        body.addView(spacer(20));
        FrameLayout frame = new FrameLayout(this);
        frame.setBackground(box(Color.BLACK, BORDER, 12));
        video = new VideoView(this);
        frame.addView(video, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        body.addView(frame, lp(ViewGroup.LayoutParams.MATCH_PARENT, S(820)));
        content.addView(body);
        video.setVideoURI(Uri.parse(BASE + asset));
        video.setOnPreparedListener(MediaPlayer::start);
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
