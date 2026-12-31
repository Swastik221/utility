package app.stoic.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** Woken by an alarm, by a button on a notification, or after a restart, when every alarm must be set again. */
public class WakeReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction() == null ? "" : i.getAction(), press = i.getStringExtra("press");
        Keeper.channels(c);
        if (a.equals("home")) Keeper.sendHome(c);
        else if (press != null) { try { Keeper.press(c, new JSONObject(press)); } catch (Exception ignored) { /* an old button */ } }
        else Keeper.wake(c);
    }
}
