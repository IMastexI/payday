package com.payday.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PaydayWidget")
public class PaydayWidgetPlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PaydayWidgetProvider.PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void update(PluginCall call) {
        JSObject data = call.getObject("data", new JSObject());
        SharedPreferences.Editor editor = prefs().edit();
        editor.putString("period_label", data.getString("periodLabel", "This period"));
        editor.putString("amount", data.getString("amount", "—"));
        editor.putString("hours", data.getString("hours", "0h"));
        editor.putString("next_payday", data.getString("nextPayday", "—"));
        editor.putInt("progress", Math.max(0, Math.min(100, data.getInteger("progress", 0))));
        editor.putBoolean("goal_enabled", data.optBoolean("goalEnabled", false));
        editor.putLong("updated_at", System.currentTimeMillis());
        editor.apply();

        PaydayWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        prefs().edit().clear().apply();
        PaydayWidgetProvider.updateAll(getContext());
        call.resolve();
    }
}
