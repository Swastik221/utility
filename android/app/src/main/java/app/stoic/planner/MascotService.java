package app.stoic.planner;

import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.app.ServiceCompat;
import java.io.File;
import java.util.HashMap;
import java.util.Map;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/** The mascot over every other app: it looks around, walks its edge, says one thing at a time and holds the day. */
public class MascotService extends Service {
    static MascotService live;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Random dice = new Random();
    private final Map<String, Bitmap> frames = new HashMap<>();
    private WindowManager wm;
    private JSONObject plan = new JSONObject(), saying;
    private String look = "", frame = "";
    private LinearLayout body;
    private ImageView face;
    private TextView pill;
    private WindowManager.LayoutParams at;
    private View bubble, home;
    private FrameLayout ring;
    private ValueAnimator walk;
    private boolean right = true, dragging, awake = true;
    private float d;

    /** Out if the plan says so and Android allows it, home if not. */
    static void follow(Context c) {
        JSONObject m = Keeper.plan(c).optJSONObject("mascot");
        boolean out = m != null && m.optBoolean("out") && Settings.canDrawOverlays(c) && new File(Vault.dir(c, "frames"), m.optString("look") + "/done").exists();
        MascotService s = live;
        if (s != null) { s.h.post(out ? s::load : s::leave); return; }
        if (!out) return;
        try { c.startForegroundService(new Intent(c, MascotService.class)); } catch (IllegalStateException e) { android.util.Log.w("Stoic", "cannot start the mascot from here"); }
    }

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public void onCreate() {
        super.onCreate();
        live = this; wm = getSystemService(WindowManager.class); d = getResources().getDisplayMetrics().density;
        Keeper.channels(this);
        ServiceCompat.startForeground(this, Keeper.ONGOING, Keeper.ongoing(this), Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0);
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_ON); f.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(screen, f);
        awake = getSystemService(PowerManager.class).isInteractive();
        load();
    }
    @Override public int onStartCommand(Intent i, int flags, int id) { return START_STICKY; }
    @Override public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (walk != null) walk.cancel();
        for (View v : new View[] { ring, bubble, home, body }) remove(v);
        try { unregisterReceiver(screen); } catch (IllegalArgumentException ignored) { /* never registered */ }
        live = null;
        super.onDestroy();
        Keeper.refresh(getApplicationContext());
    }
    private void leave() { closeRing(); if (body != null) face.animate().translationX(dp(right ? 160 : -160)).setDuration(220).withEndAction(this::stopSelf).start(); else stopSelf(); }
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            awake = Intent.ACTION_SCREEN_ON.equals(i.getAction());
            h.removeCallbacks(live()); h.removeCallbacks(second);
            if (awake) { h.post(live()); h.post(second); } else { closeRing(); if (walk != null) walk.cancel(); }
        }
    };

    // ---------- Building ----------
    private int dp(float v) { return Math.round(v * d); }
    private int color(String k, int or) { JSONObject c = plan.optJSONObject("colors"); try { return c == null ? or : Color.parseColor(c.optString(k)); } catch (RuntimeException e) { return or; } }
    private boolean pixel() { return !"nerds".equals(plan.optString("theme")); }
    private static void remove(View v) { if (v != null && v.isAttachedToWindow()) { try { v.getContext().getSystemService(WindowManager.class).removeViewImmediate(v); } catch (IllegalArgumentException ignored) { /* already gone */ } } }
    private WindowManager.LayoutParams window(int w, int hh, int flags) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, hh, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED | flags, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT; p.setTitle("Stoic");
        return p;
    }
    /** The part of the screen between the system bars. Window positions are counted from its corner. */
    private Point area() {
        if (Build.VERSION.SDK_INT >= 30) {
            android.view.WindowMetrics m = wm.getMaximumWindowMetrics();
            android.graphics.Insets i = m.getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Rect b = m.getBounds();
            return new Point(b.width() - i.left - i.right, b.height() - i.top - i.bottom);
        }
        Point p = new Point(); wm.getDefaultDisplay().getSize(p); return p;
    }
    private int size() { JSONObject m = plan.optJSONObject("mascot"); return dp(m == null ? 94 : m.optInt("size", 94)); }

    @SuppressLint("ClickableViewAccessibility")
    private void load() {
        plan = Keeper.plan(this);
        JSONObject m = plan.optJSONObject("mascot");
        String l = m == null ? "" : m.optString("look");
        if (!l.equals(look)) {
            look = l; frames.clear(); frame = "";
            File[] all = new File(Vault.dir(this, "frames"), l).listFiles();
            if (all != null) for (File f : all) if (f.getName().endsWith(".png")) { Bitmap b = BitmapFactory.decodeFile(f.getPath()); if (b != null) frames.put(f.getName().replace(".png", ""), b); }
        }
        if (body == null) {
            SharedPreferences p = getSharedPreferences("mascot", MODE_PRIVATE);
            right = p.getBoolean("right", true);
            body = new LinearLayout(this); body.setOrientation(LinearLayout.VERTICAL); body.setGravity(Gravity.CENTER_HORIZONTAL);
            face = new ImageView(this); face.setScaleType(ImageView.ScaleType.FIT_CENTER);
            pill = new TextView(this); pill.setGravity(Gravity.CENTER); pill.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD)); pill.setTextSize(13); pill.setVisibility(View.GONE); pill.setFontFeatureSettings("tnum");
            body.addView(face); body.addView(pill, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            body.setOnTouchListener(this::touch);
            at = window(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
            at.y = Math.round(p.getFloat("y", 0.62f) * area().y);
            settle(false);
            try { wm.addView(body, at); } catch (RuntimeException e) { stopSelf(); return; }
            body.setAlpha(0); body.animate().alpha(1).setDuration(260).start();
            h.postDelayed(live(), 900); h.postDelayed(wander, 60_000 + dice.nextInt(120_000));
        }
        int s = size();
        face.setLayoutParams(new LinearLayout.LayoutParams(s, Math.round(s * 1.125f)));
        String name = m == null ? "Stoic" : m.optString("name");
        body.setContentDescription(name + ". Tap for your day, drag to move.");
        pill.setTextColor(color("onHot", Color.BLACK)); pill.setBackground(card(color("hot", Color.RED), 0, pixel() ? 0 : 99)); pill.setPadding(dp(9), dp(3), dp(9), dp(4));
        show("idle");
        if (body.isAttachedToWindow()) { settle(false); move(); }
        h.removeCallbacks(second); h.post(second);
        getSystemService(android.app.NotificationManager.class).notify(Keeper.ONGOING, Keeper.ongoing(this));
    }
    private GradientDrawable card(int fill, int line, float radius) { GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setCornerRadius(dp(radius)); if (line != 0) g.setStroke(dp(1.5f), line); return g; }
    private void show(String f) {
        if (f.equals(frame) || !frames.containsKey(f)) return;
        frame = f;
        BitmapDrawable b = new BitmapDrawable(getResources(), frames.get(f));
        b.setFilterBitmap(!pixel() || !look.matches("(ronin|emperor|runner|inventor|countess|orator|custom).*"));
        face.setImageDrawable(b);
    }
    private void move() { if (body != null && body.isAttachedToWindow()) wm.updateViewLayout(body, at); }
    /** Rests against the nearer side, wholly on the screen. */
    private void settle(boolean glide) {
        Point a = area(); int s = size(), x = right ? a.x - s - dp(2) : dp(2), y = Math.max(dp(4), Math.min(at.y, a.y - Math.round(s * 1.125f) - dp(30)));
        if (!glide) { at.x = x; at.y = y; return; }
        int x0 = at.x, y0 = at.y;
        ValueAnimator v = ValueAnimator.ofFloat(0, 1); v.setDuration(340); v.setInterpolator(new OvershootInterpolator(1.4f));
        v.addUpdateListener(q -> { float k = (float) q.getAnimatedValue(); at.x = Math.round(x0 + (x - x0) * k); at.y = Math.round(y0 + (y - y0) * Math.min(1, k)); move(); });
        v.start();
        getSharedPreferences("mascot", MODE_PRIVATE).edit().putBoolean("right", right).putFloat("y", (float) y / Math.max(1, a.y)).apply();
    }
    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        d = getResources().getDisplayMetrics().density;
        closeRing(); quiet();
        if (body != null) { at.y = Math.round(getSharedPreferences("mascot", MODE_PRIVATE).getFloat("y", 0.62f) * area().y); settle(false); move(); }
    }

    // ---------- Being alive ----------
    private Runnable living;
    private Runnable live() { if (living == null) living = this::breathe; return living; }
    /** Mostly still, with a blink or a glance every few seconds. Nothing runs while the screen is off. */
    private void breathe() {
        if (!awake) return;
        String rest = saying != null && ("rest".equals(saying.optString("mood")) || "water".equals(saying.optString("mood"))) ? saying.optString("mood") : "idle";
        int n = dice.nextInt(10);
        String now = n < 6 ? "blink" : n < 8 ? (right ? "left" : "right") : n < 9 ? "up" : (right ? "right" : "left");
        show(now);
        h.postDelayed(() -> { if (!dragging) show(rest); }, now.equals("blink") ? 130 : 1100);
        h.postDelayed(live(), 2600 + dice.nextInt(4200));
    }
    private final Runnable second = new Runnable() {
        @Override public void run() {
            JSONObject f = plan.optJSONObject("focus");
            if (f == null) { pill.setVisibility(View.GONE); return; }
            long left = f.optBoolean("paused") ? f.optLong("left") : f.optLong("endsAt") - System.currentTimeMillis();
            pill.setVisibility(View.VISIBLE); pill.setText(clock(left)); pill.setAlpha(f.optBoolean("paused") ? .6f : 1);
            if (left <= 0 && !f.optBoolean("paused")) { Keeper.wake(MascotService.this); if (left < -3000) { pill.setVisibility(View.GONE); return; } }
            if (awake) h.postDelayed(this, f.optBoolean("paused") ? 5000 : 1000 - System.currentTimeMillis() % 1000 + 5);
        }
    };
    private static String clock(long ms) { long s = Math.max(0, (ms + 999) / 1000); return (s >= 3600 ? s / 3600 + ":" + two(s / 60 % 60) : "" + s / 60) + ":" + two(s % 60); }
    private static String two(long n) { return n < 10 ? "0" + n : "" + n; }
    private final Runnable wander = new Runnable() {
        @Override public void run() {
            h.postDelayed(this, 120_000 + dice.nextInt(200_000));
            JSONObject m = plan.optJSONObject("mascot");
            if (!awake || dragging || ring != null || bubble != null || m == null || !m.optBoolean("wander")) return;
            int top = dp(40), low = area().y - size() - dp(120), to = Math.max(top, Math.min(low, at.y + dp((dice.nextBoolean() ? 1 : -1) * (70 + dice.nextInt(150))))), from = at.y;
            if (Math.abs(to - from) < dp(30)) return;
            walk = ValueAnimator.ofInt(from, to); walk.setDuration(Math.abs(to - from) * 1000L / dp(46)); walk.setInterpolator(new android.view.animation.AccelerateDecelerateInterpolator());
            walk.addUpdateListener(v -> { if (dragging) { v.cancel(); return; } at.y = (int) v.getAnimatedValue(); boolean step = v.getCurrentPlayTime() / 240 % 2 == 0; show(step ? "walk" : "idle"); face.setRotation(step ? 3 : -3); move(); });
            walk.addListener(new android.animation.AnimatorListenerAdapter() { @Override public void onAnimationEnd(android.animation.Animator x) { face.setRotation(0); show("idle"); getSharedPreferences("mascot", MODE_PRIVATE).edit().putFloat("y", (float) at.y / Math.max(1, area().y)).apply(); } });
            walk.start();
        }
    };

    // ---------- Touch ----------
    private float downX, downY; private int fromX, fromY;
    private boolean touch(View v, MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: downX = e.getRawX(); downY = e.getRawY(); fromX = at.x; fromY = at.y; face.animate().scaleX(.94f).scaleY(.94f).setDuration(90).start(); return true;
            case MotionEvent.ACTION_MOVE: {
                float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                if (!dragging && Math.hypot(dx, dy) > ViewConfiguration.get(this).getScaledTouchSlop() * 1.4) { dragging = true; if (walk != null) walk.cancel(); closeRing(); quiet(); showHome(); show("up"); }
                if (dragging) { at.x = fromX + Math.round(dx); at.y = fromY + Math.round(dy); face.setRotation(Math.max(-14, Math.min(14, dx / dp(6)))); move(); lightHome(overHome()); }
                return true;
            }
            case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL:
                face.animate().scaleX(1).scaleY(1).rotation(0).setDuration(140).start();
                if (dragging) {
                    dragging = false; boolean gone = overHome(); hideHome();
                    if (gone && e.getActionMasked() == MotionEvent.ACTION_UP) { Keeper.sendHome(this); return true; }
                    right = at.x + size() / 2 > area().x / 2; show("idle"); settle(true);
                } else if (e.getActionMasked() == MotionEvent.ACTION_UP) { v.performClick(); v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); if (ring != null) closeRing(); else openRing(); }
                return true;
            default: return false;
        }
    }
    private void showHome() {
        TextView t = new TextView(this); t.setText("Send home"); t.setTextColor(color("ink", Color.WHITE)); t.setGravity(Gravity.CENTER); t.setTextSize(14); t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        WindowManager.LayoutParams p = window(dp(148), dp(56), WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE); p.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL; p.y = dp(36);
        home = t; lightHome(false); t.setAlpha(0); wm.addView(t, p); t.animate().alpha(1).setDuration(140).start();
    }
    private boolean overHome() { Point a = area(); int s = size(); return at.y + s * 1.1f > a.y - dp(104) && Math.abs(at.x + s / 2 - a.x / 2) < dp(104); }
    private void lightHome(boolean on) { if (home instanceof TextView t) { t.setBackground(card(on ? color("hot", Color.RED) : color("panel", Color.BLACK), color(on ? "hot" : "line", Color.GRAY), pixel() ? 0 : 28)); t.setTextColor(color(on ? "onHot" : "ink", Color.WHITE)); } }
    private void hideHome() { remove(home); home = null; }

    // ---------- The ring ----------
    private void openRing() {
        quiet();
        JSONArray l = plan.optJSONArray("ring");
        if (l == null || l.length() == 0) return;
        Point a = area(); int s = size(), n = l.length(), coin = dp(56), cx = at.x + s / 2, cy = at.y + Math.round(s * 0.56f), r = s / 2 + dp(66);
        FrameLayout f = new FrameLayout(this); f.setBackgroundColor(0x73000000); f.setAlpha(0); f.setOnClickListener(v -> closeRing()); f.setContentDescription("Close");
        // Fans inward from the edge, and leans away from the top or bottom when there is no room
        double step = 36, lean = 0, base = right ? 180 : 0;
        for (int tries = 0; tries < 30; tries++) {
            double hi = 1e9, lo = -1e9;
            for (int i = 0; i < n; i++) { double y = cy + Math.sin(Math.toRadians(base + (i - (n - 1) / 2.0) * step + lean)) * r; hi = Math.min(hi, y); lo = Math.max(lo, y); }
            if (hi < coin * 0.7) lean += right ? -3 : 3; else if (lo > a.y - coin * 0.7) lean += right ? 3 : -3; else break;
        }
        for (int k = 0; k < n; k++) {
            // The main action sits straight inward, where the thumb already is
            int slot = k == 0 ? (n - 1) / 2 : k <= (n - 1) / 2 ? (n - 1) / 2 - k : k;
            JSONObject o = l.optJSONObject(k);
            double t = Math.toRadians(base + (right ? -1 : 1) * (slot - (n - 1) / 2.0) * step + lean);
            int x = (int) Math.round(cx + Math.cos(t) * r), y = (int) Math.round(cy + Math.sin(t) * r);
            boolean hot = o.optBoolean("hot");
            Coin c = new Coin(this, o.optString("icon"), o.optString("label"), pixel(), hot, color("ink", Color.WHITE), color("panel", Color.BLACK), color("line", Color.GRAY), color("hot", Color.RED), color("onHot", Color.BLACK));
            FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(coin, coin); p.leftMargin = x - coin / 2; p.topMargin = y - coin / 2;
            c.setOnClickListener(v -> { v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); choose(o); });
            c.setTranslationX(cx - x); c.setTranslationY(cy - y); c.setScaleX(.3f); c.setScaleY(.3f); c.setAlpha(0);
            c.animate().translationX(0).translationY(0).scaleX(1).scaleY(1).alpha(1).setStartDelay(28L * Math.abs(slot - (n - 1) / 2)).setDuration(260).setInterpolator(new OvershootInterpolator(1.5f)).start();
            f.addView(c, p);
            TextView w = new TextView(this); w.setText(o.optString("label")); w.setTextColor(Color.WHITE); w.setTextSize(14); w.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); w.setShadowLayer(dp(3), 0, 1, 0xcc000000); w.setGravity((right ? Gravity.RIGHT : Gravity.LEFT) | Gravity.CENTER_VERTICAL); w.setSingleLine(true); w.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            FrameLayout.LayoutParams q = new FrameLayout.LayoutParams(dp(180), coin); q.topMargin = y - coin / 2; q.leftMargin = right ? x - coin / 2 - dp(188) : x + coin / 2 + dp(8);
            w.setAlpha(0); w.animate().alpha(1).setStartDelay(150).setDuration(160).start(); f.addView(w, q);
        }
        JSONObject now = plan.optJSONObject("now");
        if (now != null) {
            LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setBackground(card(color("panel", Color.BLACK), color("line", Color.GRAY), pixel() ? 0 : 14)); c.setPadding(dp(16), dp(12), dp(16), dp(13));
            c.addView(words(now.optString("sub"), 13, "soft", false)); TextView t = words(now.optString("title"), 18, "ink", true); t.setMaxLines(2); t.setEllipsize(android.text.TextUtils.TruncateAt.END); c.addView(t);
            FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(Math.min(dp(320), a.x - dp(32)), ViewGroup.LayoutParams.WRAP_CONTENT); p.gravity = (right ? Gravity.RIGHT : Gravity.LEFT) | (cy > a.y / 2 ? Gravity.BOTTOM : Gravity.TOP);
            p.leftMargin = p.rightMargin = dp(16); if (cy > a.y / 2) p.bottomMargin = a.y - cy + r + dp(46); else p.topMargin = cy + r + dp(46);
            c.setOnClickListener(v -> { closeRing(); page("today"); }); f.addView(c, p);
        }
        ring = f;
        WindowManager.LayoutParams p = window(a.x, a.y, 0);
        try { wm.addView(f, p); } catch (RuntimeException e) { ring = null; return; }
        // The mascot stays in front of its own shade
        wm.removeViewImmediate(body); wm.addView(body, at);
        f.animate().alpha(1).setDuration(130).start(); show(right ? "left" : "right");
        h.postDelayed(ringTimeout, 15_000);
    }
    private final Runnable ringTimeout = this::closeRing;
    private void closeRing() { h.removeCallbacks(ringTimeout); FrameLayout f = ring; if (f == null) return; ring = null; f.setOnClickListener(null); f.animate().alpha(0).setDuration(110).withEndAction(() -> remove(f)).start(); show("idle"); }
    private void choose(JSONObject o) {
        closeRing();
        String open = Keeper.text(o, "open"), said = Keeper.text(o, "said");
        if (open != null) { page(open); return; }
        Keeper.press(this, o);
        JSONObject t = o.optJSONObject("timer");
        tell(said != null ? said : t != null ? Math.round(t.optDouble("minutes")) + (pixel() ? " minutes. Go." : " minutes. Off we go!") : "Okay.");
        hop();
    }
    private void hop() { show("happy"); face.animate().translationY(-dp(12)).setDuration(130).withEndAction(() -> face.animate().translationY(0).setDuration(200).setInterpolator(new OvershootInterpolator(2)).start()).start(); h.postDelayed(() -> show("idle"), 1300); }
    private void page(String p) { startActivity(new Intent(this, MainActivity.class).setAction("page:" + p).putExtra("page", p).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }

    // ---------- Speaking ----------
    private TextView words(String t, int sp, String color, boolean bold) { TextView v = new TextView(this); v.setText(t); v.setTextSize(sp); v.setTextColor(color(color, Color.WHITE)); v.setLineSpacing(0, 1.12f); if (bold) v.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD)); return v; }
    private void tell(String t) { JSONObject x = new JSONObject(); Keeper.put(x, "text", t); Keeper.put(x, "short", true); say(x); }
    void say(JSONObject x) { h.post(() -> speak(x)); }
    private void speak(JSONObject x) {
        if (body == null || !body.isAttachedToWindow()) return;
        closeRing(); quiet(); saying = x;
        Point a = area(); boolean brief = x.optBoolean("short"); int max = Math.min(dp(300), a.x - dp(28));
        LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(15), dp(12), dp(15), dp(brief ? 12 : 13));
        c.setBackground(card(color("panel", Color.BLACK), color(x.optBoolean("loud") ? "hot" : "line", Color.GRAY), pixel() ? 0 : 16)); c.setElevation(dp(8));
        c.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        c.addView(words(x.optString("text"), 16, "ink", false));
        JSONArray l = x.optJSONArray("buttons");
        if (l != null && l.length() > 0) {
            int chars = 0; for (int i = 0; i < l.length(); i++) chars += l.optJSONObject(i).optString("label").length() + 5;
            LinearLayout row = new LinearLayout(this); boolean stack = chars > 32; row.setOrientation(stack ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL); row.setPadding(0, dp(11), 0, 0);
            for (int i = 0; i < l.length(); i++) {
                JSONObject b = l.optJSONObject(i); boolean first = i == 0;
                TextView v = words(b.optString("label"), 15, first ? "onHot" : "ink", true); v.setGravity(Gravity.CENTER); v.setPadding(dp(14), 0, dp(14), 0); v.setMinHeight(dp(42)); v.setBackground(card(color(first ? "hot" : "panel", Color.RED), color(first ? "hot" : "line", Color.GRAY), pixel() ? 0 : 10)); v.setClickable(true); v.setFocusable(true);
                v.setOnClickListener(q -> { q.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); quiet(); String link = Keeper.text(b, "link"), open = Keeper.text(b, "open"); JSONObject p = b; Keeper.press(this, p); if (link != null) Keeper.follow(this, link); else if (open != null) startActivity(new Intent(this, MainActivity.class).setAction("back").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); else hop(); });
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(stack ? ViewGroup.LayoutParams.MATCH_PARENT : ViewGroup.LayoutParams.WRAP_CONTENT, dp(42)); if (i > 0) { if (stack) p.topMargin = dp(7); else p.leftMargin = dp(7); }
                row.addView(v, p);
            }
            c.addView(row);
        }
        c.measure(View.MeasureSpec.makeMeasureSpec(max, View.MeasureSpec.AT_MOST), View.MeasureSpec.makeMeasureSpec(a.y, View.MeasureSpec.AT_MOST));
        WindowManager.LayoutParams p = window(c.getMeasuredWidth(), ViewGroup.LayoutParams.WRAP_CONTENT, 0); int s = size(), above = at.y - c.getMeasuredHeight() - dp(8);
        p.x = right ? a.x - c.getMeasuredWidth() - dp(12) : dp(12); p.y = above > dp(8) ? above : Math.min(a.y - c.getMeasuredHeight() - dp(8), at.y + Math.round(s * 1.125f) + dp(34));
        bubble = c; c.setAlpha(0); c.setTranslationY(dp(10));
        try { wm.addView(c, p); } catch (RuntimeException e) { bubble = null; return; }
        c.animate().alpha(1).translationY(0).setDuration(200).setInterpolator(new DecelerateInterpolator()).start();
        if (x.optBoolean("loud")) { android.os.Vibrator v = getSystemService(android.os.Vibrator.class); if (v != null) v.vibrate(android.os.VibrationEffect.createWaveform(new long[] { 0, 60, 90, 60 }, -1)); hop(); }
        else { show("talk"); h.postDelayed(() -> show("idle"), 220); h.postDelayed(() -> show("talk"), 420); h.postDelayed(() -> show("idle"), 640); }
        h.postDelayed(hush, brief ? 2600 : x.optBoolean("loud") ? 120_000 : 45_000);
    }
    private final Runnable hush = this::quiet;
    private void quiet() { h.removeCallbacks(hush); saying = null; View b = bubble; bubble = null; if (b != null) b.animate().alpha(0).setDuration(110).withEndAction(() -> remove(b)).start(); }
}
