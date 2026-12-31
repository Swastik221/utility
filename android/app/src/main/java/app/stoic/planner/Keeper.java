package app.stoic.planner;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.File;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps the plan while the app is closed. The app works out what to say and when; this wakes the phone at those
 * moments, shows each message once, and writes down what was pressed so the app can catch up later.
 */
final class Keeper {
    static final int ONGOING = 1, MESSAGE = 2;
    static final String TIMERS = "timers", GENTLE = "gentle", COMPANION = "companion";

    private static File planFile(Context c) { return new File(Vault.dir(c), "plan.json"); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("keeper", Context.MODE_PRIVATE); }

    static JSONObject plan(Context c) {
        String t = planFile(c).exists() ? Vault.text(planFile(c)) : null;
        try { return t == null ? new JSONObject() : new JSONObject(t); } catch (JSONException e) { return new JSONObject(); }
    }
    static void store(Context c, JSONObject p) { try { Vault.write(planFile(c), p.toString().getBytes(StandardCharsets.UTF_8)); } catch (Exception e) { android.util.Log.e("Stoic", "plan", e); } }
    static void setPlan(Context c, String json) throws JSONException {
        synchronized (Vault.LOCK) { store(c, new JSONObject(json)); }
        prefs(c).edit().putLong("done", System.currentTimeMillis()).apply();
        refresh(c);
    }
    /** Brings alarms, the timer in the notification bar and the mascot in line with the plan. */
    static void refresh(Context c) {
        schedule(c);
        MascotService.follow(c);
        NotificationManagerCompat n = NotificationManagerCompat.from(c);
        JSONObject f = plan(c).optJSONObject("focus");
        if (MascotService.live == null) { if (f == null) n.cancel(ONGOING); else post(c, ONGOING, ongoing(c)); }
    }

    // ---------- Waking up ----------
    private static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent(c, WakeReceiver.class).setAction("wake"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        long done = prefs(c).getLong("done", 0), next = Long.MAX_VALUE;
        JSONArray l = plan(c).optJSONArray("items");
        if (l == null) return;
        for (int i = 0; i < l.length(); i++) { long at = l.optJSONObject(i).optLong("at"); if (at > done && at < next) next = at; }
        if (next == Long.MAX_VALUE) return;
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi); }
    }
    /** Says what is due now. After a long sleep only the latest message is worth hearing. */
    static void wake(Context c) {
        JSONObject say = null;
        synchronized (Vault.LOCK) {
            long now = System.currentTimeMillis() + 1500, done = prefs(c).getLong("done", 0);
            JSONObject p = plan(c);
            JSONArray l = p.optJSONArray("items");
            if (l != null) for (int i = 0; i < l.length(); i++) {
                JSONObject x = l.optJSONObject(i);
                long at = x.optLong("at");
                if (at <= done || at > now) continue;
                done = at;
                boolean loud = x.optBoolean("loud");
                if (x.optString("kind").equals("focus")) { p.remove("focus"); store(c, p); }
                if (now - at > (loud ? 60 : 15) * 60_000L) continue;
                if (say == null || loud || !say.optBoolean("loud")) say = x;
            }
            prefs(c).edit().putLong("done", done).commit();
        }
        if (say != null) deliver(c, say);
        refresh(c);
    }
    private static void deliver(Context c, JSONObject x) {
        JSONObject h = event("shown");
        put(h, "key", x.optString("key"));
        log(c, h);
        boolean awake = c.getSystemService(PowerManager.class).isInteractive() && !c.getSystemService(KeyguardManager.class).isKeyguardLocked();
        if (awake && MascotService.live != null) MascotService.live.say(x);
        else if (awake && MainActivity.visible) StoicPlugin.say(x.optString("key"));
        else post(c, MESSAGE, message(c, x));
        StoicPlugin.news();
    }

    // ---------- What the person did ----------
    static JSONObject event(String type) { JSONObject h = new JSONObject(); put(h, "type", type); put(h, "at", System.currentTimeMillis()); return h; }
    static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (JSONException ignored) { } }
    static void log(Context c, JSONObject h) {
        synchronized (Vault.LOCK) {
            File f = new File(Vault.dir(c), "happened.json");
            JSONArray l;
            try { String t = f.exists() ? Vault.text(f) : null; l = t == null ? new JSONArray() : new JSONArray(t); } catch (JSONException e) { l = new JSONArray(); }
            l.put(h);
            try { Vault.write(f, l.toString().getBytes(StandardCharsets.UTF_8)); } catch (Exception e) { android.util.Log.e("Stoic", "log", e); }
        }
    }
    static String takeLog(Context c) {
        synchronized (Vault.LOCK) { File f = new File(Vault.dir(c), "happened.json"); String t = f.exists() ? Vault.text(f) : null; f.delete(); return t == null ? "[]" : t; }
    }
    /** A button on a message, or an action around the mascot. The plan is corrected at once, without waiting for the app. */
    static void press(Context c, JSONObject b) {
        JSONObject h = event("press");
        JSONArray actions = b.optJSONArray("actions");
        put(h, "actions", actions == null ? new JSONArray() : actions);
        if (text(b, "open") != null && !"link".equals(text(b, "open"))) put(h, "page", text(b, "open"));
        log(c, h);
        long now = System.currentTimeMillis();
        synchronized (Vault.LOCK) {
            JSONObject p = plan(c), timer = b.optJSONObject("timer");
            JSONArray old = p.optJSONArray("items"), kept = new JSONArray();
            for (int i = 0; old != null && i < old.length(); i++) if (!stale(old.optJSONObject(i), actions, now, b.optBoolean("clears") || timer != null)) kept.put(old.optJSONObject(i));
            if (b.optBoolean("clears")) p.remove("focus");
            if (timer != null) {
                long len = Math.round(timer.optDouble("minutes") * 60_000);
                JSONObject f = new JSONObject(), end = timer.optJSONObject("end");
                put(f, "endsAt", now + len); put(f, "left", len); put(f, "paused", false); put(f, "title", timer.optString("title"));
                put(p, "focus", f); put(end, "at", now + len); kept.put(end);
            }
            put(p, "items", kept);
            store(c, p);
        }
        NotificationManagerCompat.from(c).cancel(MESSAGE);
        refresh(c);
        StoicPlugin.news();
    }
    private static boolean stale(JSONObject x, JSONArray actions, long now, boolean focus) {
        String kind = x.optString("kind");
        if (focus && kind.equals("focus")) return true;
        for (int i = 0; actions != null && i < actions.length(); i++) {
            JSONObject a = actions.optJSONObject(i);
            String t = a.optString("type");
            if (t.equals("task.done") && a.optString("id").equals(text(x, "about"))) return true;
            if (t.equals("care.water") && kind.equals("water") && x.optLong("at") - now < 45 * 60_000L) return true;
            if (t.equals("care.snooze") && a.optString("kind").equals(kind) && x.optLong("at") - now < a.optLong("minutes") * 60_000L) return true;
        }
        return false;
    }
    static String text(JSONObject o, String k) { return o.isNull(k) ? null : o.optString(k); }

    // ---------- Notifications ----------
    static void channels(Context c) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        NotificationChannel t = new NotificationChannel(TIMERS, "Timers and meetings", NotificationManager.IMPORTANCE_HIGH), g = new NotificationChannel(GENTLE, "Gentle reminders", NotificationManager.IMPORTANCE_DEFAULT), m = new NotificationChannel(COMPANION, "Mascot and running timer", NotificationManager.IMPORTANCE_LOW);
        t.setDescription("When a timer ends, and five minutes before a meeting"); t.enableVibration(true);
        g.setDescription("Water, breaks, meals, workouts and the end of the day"); m.setDescription("Shown while your mascot is out or a timer runs"); m.setShowBadge(false);
        n.createNotificationChannels(java.util.List.of(t, g, m));
    }
    private static void post(Context c, int id, Notification n) { try { NotificationManagerCompat.from(c).notify(id, n); } catch (SecurityException ignored) { /* not allowed yet */ } }
    private static int hot(Context c) { JSONObject k = plan(c).optJSONObject("colors"); return k == null ? 0xfff05a3c : Color.parseColor(k.optString("hot", "#f05a3c")); }
    static PendingIntent opens(Context c, String page, int code) { return PendingIntent.getActivity(c, code, new Intent(c, MainActivity.class).setAction("page:" + page).putExtra("page", page), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
    private static Notification message(Context c, JSONObject x) {
        boolean loud = x.optBoolean("loud");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, loud ? TIMERS : GENTLE).setSmallIcon(R.drawable.ic_stat).setColor(hot(c)).setContentTitle(name(c)).setContentText(x.optString("text"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(x.optString("text"))).setAutoCancel(true).setContentIntent(opens(c, "today", 9)).setTimeoutAfter((loud ? 60 : 30) * 60_000L)
            .setPriority(loud ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT).setCategory(loud ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER);
        JSONArray l = x.optJSONArray("buttons");
        for (int i = 0; l != null && i < Math.min(3, l.length()); i++) {
            JSONObject v = l.optJSONObject(i);
            boolean opens = text(v, "open") != null || text(v, "link") != null;
            Intent in = new Intent(c, opens ? MainActivity.class : WakeReceiver.class).setAction("press:" + x.optString("key") + i).putExtra("press", v.toString());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            b.addAction(0, v.optString("label"), opens ? PendingIntent.getActivity(c, 20 + i, in, flags) : PendingIntent.getBroadcast(c, 20 + i, in, flags));
        }
        return b.build();
    }
    static String name(Context c) { JSONObject m = plan(c).optJSONObject("mascot"); return m == null ? "Stoic" : m.optString("name", "Stoic"); }
    /** The quiet line in the notification bar: the running timer, or simply that the mascot is out. */
    static Notification ongoing(Context c) {
        JSONObject p = plan(c), f = p.optJSONObject("focus"), now = p.optJSONObject("now");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, COMPANION).setSmallIcon(R.drawable.ic_stat).setColor(hot(c)).setOngoing(true).setSilent(true).setShowWhen(false).setContentIntent(opens(c, "today", 8)).setPriority(NotificationCompat.PRIORITY_LOW);
        if (f != null) {
            b.setContentTitle(f.optString("title")).setContentText(f.optBoolean("paused") ? "Paused" : "Timer running");
            if (!f.optBoolean("paused")) b.setShowWhen(true).setWhen(f.optLong("endsAt")).setUsesChronometer(true).setChronometerCountDown(true);
        } else b.setContentTitle(name(c) + " is out with you").setContentText(now == null ? "" : now.optString("title"));
        if (MascotService.live != null) b.addAction(0, "Send home", PendingIntent.getBroadcast(c, 40, new Intent(c, WakeReceiver.class).setAction("home"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return b.build();
    }
    static void sendHome(Context c) {
        synchronized (Vault.LOCK) { JSONObject p = plan(c), m = p.optJSONObject("mascot"); if (m != null) put(m, "out", false); store(c, p); }
        log(c, event("home"));
        refresh(c);
        StoicPlugin.news();
    }
    static void follow(Context c, String link) {
        Uri u = Uri.parse(link);
        if ("https".equals(u.getScheme())) try { c.startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { /* no browser */ }
    }
}
