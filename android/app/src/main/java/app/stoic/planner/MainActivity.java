package app.stoic.planner;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.UUID;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    static boolean visible = false;
    private static final long LIMIT = 40L * 1024 * 1024;

    @Override
    public void onCreate(Bundle saved) {
        registerPlugin(StoicPlugin.class);
        Keeper.channels(this);
        // Read before the page loads, so it opens on the right thing
        if (saved == null) take(getIntent());
        super.onCreate(saved);
        getWindow().getDecorView().setBackgroundColor(getColor(R.color.night));
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if (bridge != null) bridge.getWebView().evaluateJavascript("document.dispatchEvent(new CustomEvent('stoic:back'))", null); }
        });
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i); StoicPlugin.news(); }
    @Override public void onResume() { super.onResume(); visible = true; tell("here"); }
    @Override public void onPause() { visible = false; super.onPause(); }
    @Override public void onStop() { tell("away"); super.onStop(); }
    /** The page is told directly when it is in front and when it is not, because not every phone lets it notice by itself. */
    private void tell(String what) { if (bridge != null && bridge.getWebView() != null) bridge.getWebView().evaluateJavascript("document.dispatchEvent(new CustomEvent('stoic:" + what + "'))", null); }

    /** Opened by a button, by the mascot, or by sharing something to Stoic from another app. */
    private void take(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String press = i.getStringExtra("press"), page = i.getStringExtra("page");
        if (press != null) {
            try { JSONObject b = new JSONObject(press); Keeper.press(this, b); if (Keeper.text(b, "link") != null) Keeper.follow(this, b.optString("link")); } catch (Exception ignored) { /* an old button */ }
            i.removeExtra("press");
        } else if (page != null) { JSONObject h = Keeper.event("open"); Keeper.put(h, "page", page); Keeper.log(this, h); i.removeExtra("page"); }
        else if (Intent.ACTION_SEND.equals(i.getAction())) {
            JSONObject h = Keeper.event("share");
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            String t = i.getStringExtra(Intent.EXTRA_TEXT);
            if (u != null && i.getType() != null && i.getType().startsWith("image/")) { String f = keep(u); if (f == null) return; Keeper.put(h, "image", f); }
            else if (t != null) Keeper.put(h, "text", t.length() > 20_000 ? t.substring(0, 20_000) : t);
            else return;
            Keeper.log(this, h);
            i.setAction(Intent.ACTION_MAIN);
        }
    }
    private String keep(Uri u) {
        // Only what another app handed over. Never a path into Stoic's own files.
        if (!"content".equals(u.getScheme()) || (getPackageName() + ".fileprovider").equals(u.getAuthority())) return null;
        File to = new File(Vault.dir(this, "inbox"), UUID.randomUUID().toString());
        try (InputStream in = getContentResolver().openInputStream(u); FileOutputStream out = new FileOutputStream(to)) {
            byte[] b = new byte[65536];
            long all = 0;
            for (int n; in != null && (n = in.read(b)) > 0; ) { all += n; if (all > LIMIT) { to.delete(); return null; } out.write(b, 0, n); }
            return "inbox/" + to.getName();
        } catch (Exception e) { to.delete(); return null; }
    }
}
