package com.payday.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

public class PaydayWidgetProvider extends AppWidgetProvider {

    public static final String PREFS = "payday_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            manager.updateAppWidget(appWidgetId, buildViews(context));
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName name = new ComponentName(context, PaydayWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(name);
        RemoteViews views = buildViews(context);
        for (int id : ids) {
            manager.updateAppWidget(id, views);
        }
    }

    private static RemoteViews buildViews(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.payday_widget);

        String label = prefs.getString("period_label", "This period");
        String amount = prefs.getString("amount", "—");
        String hours = prefs.getString("hours", "0h");
        String nextPayday = prefs.getString("next_payday", "Open Payday");
        int progress = prefs.getInt("progress", 0);
        boolean goalEnabled = prefs.getBoolean("goal_enabled", false);

        views.setTextViewText(R.id.widget_period, label);
        views.setTextViewText(R.id.widget_amount, amount);
        views.setTextViewText(R.id.widget_hours, hours);
        views.setTextViewText(R.id.widget_next, nextPayday);
        views.setTextViewText(R.id.widget_goal_label, goalEnabled ? progress + "% of goal" : "Earned this period");
        views.setViewVisibility(R.id.widget_progress, goalEnabled ? View.VISIBLE : View.INVISIBLE);
        views.setProgressBar(R.id.widget_progress, 100, progress, false);

        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        return views;
    }
}
