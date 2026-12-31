package app.stoic.planner;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** The only door between the pages and the phone. Every name and path that comes through it is checked. */
@CapacitorPlugin(name = "Stoic", permissions = @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class StoicPlugin extends Plugin {
    private static StoicPlugin live;
    private static final Pattern PICTURE = Pattern.compile("[a-z0-9-]{1,64}\\.png"), LOOK = Pattern.compile("[a-z0-9-]{1,80}");
    private static final int CALENDAR_LIMIT = 8 * 1024 * 1024;
    private final ExecutorService files = Executors.newSingleThreadExecutor(), net = Executors.newSingleThreadExecutor();

    interface Work { void run() throws Exception; }
    private void later(ExecutorService on, PluginCall call, Work w) { on.execute(() -> { try { w.run(); } catch (Exception e) { call.reject(e.getMessage() == null ? "That did not work." : e.getMessage()); } }); }

    @Override public void load() { live = this; files.execute(() -> Vault.ready(getContext())); File in = Vault.dir(getContext(), "inbox"); File[] l = in.listFiles(); if (l != null) for (File f : l) if (System.currentTimeMillis() - f.lastModified() > 86_400_000L) f.delete(); }
    @Override protected void handleOnDestroy() { if (live == this) live = null; }
    static void news() { StoicPlugin p = live; if (p != null) p.notifyListeners("news", new JSObject()); }
    static void say(String key) { StoicPlugin p = live; if (p != null) p.notifyListeners("say", new JSObject().put("key", key)); }

    @PluginMethod public void info(PluginCall call) throws Exception {
        call.resolve(new JSObject().put("version", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName).put("media", Vault.dir(getContext()).getAbsolutePath()));
    }
    private String file(PluginCall call) { String n = call.getString("name", ""); if (!n.equals("state") && !n.equals("vault")) throw new IllegalArgumentException("Unknown file"); return n; }
    @PluginMethod public void read(PluginCall call) { later(files, call, () -> { JSArray a = new JSArray(); for (String s : Vault.load(getContext(), file(call))) a.put(s); call.resolve(new JSObject().put("copies", a)); }); }
    @PluginMethod public void write(PluginCall call) { later(files, call, () -> { Vault.save(getContext(), file(call), call.getString("data", "")); call.resolve(); }); }
    @PluginMethod public void erase(PluginCall call) { later(files, call, () -> { synchronized (Vault.LOCK) { Vault.erase(Vault.dir(getContext())); } Keeper.refresh(getContext()); call.resolve(); }); }

    private File picture(PluginCall call) {
        String kind = call.getString("kind", ""), f = call.getString("file", "");
        if (!(kind.equals("images") || kind.equals("shots")) || !PICTURE.matcher(f).matches()) throw new IllegalArgumentException("Unknown picture");
        return new File(Vault.dir(getContext(), kind), f);
    }
    @PluginMethod public void savePicture(PluginCall call) { later(files, call, () -> { Vault.write(picture(call), Base64.decode(call.getString("data", ""), Base64.DEFAULT)); call.resolve(); }); }
    @PluginMethod public void dropPicture(PluginCall call) { later(files, call, () -> { picture(call).delete(); call.resolve(); }); }
    @PluginMethod public void pictures(PluginCall call) { later(files, call, () -> {
        String kind = call.getString("kind", "");
        if (!kind.equals("images") && !kind.equals("shots")) throw new IllegalArgumentException("Unknown folder");
        JSArray a = new JSArray(); String[] l = Vault.dir(getContext(), kind).list(); if (l != null) for (String s : l) a.put(s);
        call.resolve(new JSObject().put("files", a));
    }); }

    private File look(PluginCall call) { String l = call.getString("look", ""); if (!LOOK.matcher(l).matches()) throw new IllegalArgumentException("Unknown look"); return new File(Vault.dir(getContext(), "frames"), l); }
    @PluginMethod public void hasFrames(PluginCall call) { call.resolve(new JSObject().put("yes", new File(look(call), "done").exists())); }
    @PluginMethod public void frames(PluginCall call) { later(files, call, () -> {
        File d = look(call), all = Vault.dir(getContext(), "frames"), old[] = all.listFiles();
        if (old != null) for (File f : old) if (!f.equals(d)) Vault.erase(f);
        d.mkdirs();
        JSObject images = call.getObject("images");
        for (Iterator<String> it = images.keys(); it.hasNext(); ) { String n = it.next(); if (!n.matches("[a-z]{1,12}")) continue; Vault.write(new File(d, n + ".png"), Base64.decode(images.getString(n), Base64.DEFAULT)); }
        Vault.write(new File(d, "done"), new byte[] { 1 });
        call.resolve();
    }); }

    @PluginMethod public void plan(PluginCall call) { later(files, call, () -> {
        Keeper.setPlan(getContext(), call.getString("json", "{}"));
        JSONObject p = Keeper.plan(getContext()), k = p.optJSONObject("colors");
        boolean light = "nerds".equals(p.optString("theme"));
        Activity a = getActivity();
        if (a != null) a.runOnUiThread(() -> {
            Window w = a.getWindow(); View v = w.getDecorView();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(w, v);
            bars.setAppearanceLightStatusBars(light); bars.setAppearanceLightNavigationBars(light);
            if (k != null) v.setBackgroundColor(Color.parseColor(k.optString("bg", "#0b0a0a")));
        });
        call.resolve();
    }); }
    @PluginMethod public void happened(PluginCall call) { later(files, call, () -> call.resolve(new JSObject().put("list", Keeper.takeLog(getContext())))); }

    // ---------- Permissions ----------
    @PluginMethod public void allowed(PluginCall call) {
        Context c = getContext();
        call.resolve(new JSObject().put("overlay", Settings.canDrawOverlays(c)).put("notify", NotificationManagerCompat.from(c).areNotificationsEnabled()).put("battery", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName())));
    }
    private void go(Intent i) { try { getActivity().startActivity(i); } catch (Exception e) { getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me())); } }
    private Uri me() { return Uri.fromParts("package", getContext().getPackageName(), null); }
    @PluginMethod public void ask(PluginCall call) {
        switch (call.getString("what", "")) {
            case "overlay": go(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, me())); break;
            case "battery": go(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, me())); break;
            case "info": go(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me())); break;
            case "notify":
                if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED && getPermissionState("notify") != PermissionState.DENIED) { requestPermissionForAlias("notify", call, "answered"); return; }
                go(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())); break;
            default: call.reject("Unknown permission"); return;
        }
        call.resolve();
    }
    @PermissionCallback private void answered(PluginCall call) { call.resolve(); Keeper.refresh(getContext()); }

    // ---------- Reaching outside ----------
    @PluginMethod public void copy(PluginCall call) { getContext().getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Stoic", call.getString("text", ""))); call.resolve(); }
    @PluginMethod public void open(PluginCall call) { Keeper.follow(getActivity(), call.getString("url", "")); call.resolve(); }
    @PluginMethod public void leave(PluginCall call) { getActivity().moveTaskToBack(true); call.resolve(); }
    @PluginMethod public void save(PluginCall call) {
        startActivityForResult(call, new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(call.getString("mime", "text/plain")).putExtra(Intent.EXTRA_TITLE, call.getString("name", "stoic")), "saved");
    }
    @ActivityCallback private void saved(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Uri u = r.getData() == null ? null : r.getData().getData();
        if (r.getResultCode() != Activity.RESULT_OK || u == null) { call.resolve(new JSObject().put("saved", false)); return; }
        later(files, call, () -> {
            String d = call.getString("data", "");
            try (OutputStream out = getContext().getContentResolver().openOutputStream(u, "wt")) { out.write(Boolean.TRUE.equals(call.getBoolean("base64")) ? Base64.decode(d, Base64.DEFAULT) : d.getBytes(StandardCharsets.UTF_8)); }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    /** Calendar links are private addresses, so they are fetched here and only over https, never inside a home or office network. */
    @PluginMethod public void calendar(PluginCall call) { later(net, call, () -> {
        URL url = safe(new URL(call.getString("url", "")));
        for (int hop = 0; hop < 5; hop++) {
            HttpsURLConnection h = (HttpsURLConnection) url.openConnection();
            h.setInstanceFollowRedirects(false); h.setConnectTimeout(12_000); h.setReadTimeout(12_000); h.setRequestProperty("Accept", "text/calendar"); h.setRequestProperty("User-Agent", "Stoic");
            try {
                int s = h.getResponseCode();
                if (s >= 300 && s < 400) { String to = h.getHeaderField("Location"); if (to == null) throw new Exception("The calendar link leads nowhere."); url = safe(new URL(url, to)); continue; }
                if (s != 200) throw new Exception(s == 404 ? "That calendar link no longer works. Copy it again from your calendar." : "The calendar answered with error " + s + ".");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                long stop = System.currentTimeMillis() + 25_000;
                try (InputStream in = h.getInputStream()) { byte[] b = new byte[65536]; for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > CALENDAR_LIMIT) throw new Exception("That calendar is too large."); if (System.currentTimeMillis() > stop) throw new Exception("That calendar took too long to load."); } }
                call.resolve(new JSObject().put("text", out.toString("UTF-8")));
                return;
            } catch (java.io.IOException e) { throw new Exception("Could not reach your calendar. Check the link and your connection."); }
            finally { h.disconnect(); }
        }
        throw new Exception("The calendar link redirects too many times.");
    }); }
    private static URL safe(URL u) throws Exception {
        if (!u.getProtocol().equals("https") || u.getUserInfo() != null || (u.getPort() != -1 && u.getPort() != 443)) throw new Exception("That does not look like a calendar link. It should start with https://");
        InetAddress[] l;
        try { l = InetAddress.getAllByName(u.getHost()); } catch (Exception e) { throw new Exception("Could not reach that address. Check the link and your connection."); }
        for (InetAddress a : l) {
            byte[] b = a.getAddress();
            boolean shared = b.length == 4 && (b[0] & 255) == 100 && (b[1] & 192) == 64, unique = b.length == 16 && (b[0] & 254) == 252;
            if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress() || shared || unique) throw new Exception("That link points inside a private network, so it was refused.");
        }
        return u;
    }
}
