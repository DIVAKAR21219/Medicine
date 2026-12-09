package com.smartmed.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Fires when a scheduled medicine reminder alarm triggers and reschedules future doses.
 */
public class ReminderAlarmReceiver extends BroadcastReceiver {
    public static final String EXTRA_REMINDER_ID = "reminder_id";
    public static final String EXTRA_NAME = "medicine_name";
    public static final String EXTRA_DOSE = "medicine_dose";
    public static final String EXTRA_TIME = "medicine_time";
    public static final String EXTRA_END_DATE = "medicine_end_date";
    public static final String EXTRA_NOTIFICATION_ID = "notification_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        String name = intent.getStringExtra(EXTRA_NAME);
        String dose = intent.getStringExtra(EXTRA_DOSE);
        String time = intent.getStringExtra(EXTRA_TIME);
        int notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, (int) System.currentTimeMillis());

        String title = (name != null && !name.isEmpty())
                ? "Medicine Reminder: " + name
                : "Smart Medicine Reminder";
        String body = (dose != null && !dose.isEmpty() ? dose : "Follow prescribed instructions")
                + (time != null && !time.isEmpty() ? " · Scheduled at " + time : "");

        NotificationHelper.showReminderNotification(context, notificationId, title, body);
        ReminderScheduler.rescheduleAll(context);
    }
}
