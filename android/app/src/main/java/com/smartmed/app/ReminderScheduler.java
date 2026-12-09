package com.smartmed.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Persists reminder schedules in SharedPreferences and schedules reliable local alarms via AlarmManager.
 */
public final class ReminderScheduler {
    private static final String PREFS_NAME = "SmartMedReminderPrefs";
    private static final String KEY_REMINDERS_JSON = "reminders_json";
    private static final String KEY_REQUEST_CODES = "scheduled_request_codes";

    private ReminderScheduler() {
    }

    public static void saveAndScheduleAll(Context context, String remindersJson) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_REMINDERS_JSON, remindersJson != null ? remindersJson : "[]").apply();
        rescheduleAll(context);
    }

    public static String loadSavedRemindersJson(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getString(KEY_REMINDERS_JSON, "[]");
    }

    public static void rescheduleAll(Context context) {
        NotificationHelper.ensureChannel(context);
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> previousCodes = prefs.getStringSet(KEY_REQUEST_CODES, new HashSet<>());
        for (String codeStr : previousCodes) {
            try {
                int code = Integer.parseInt(codeStr);
                PendingIntent cancelPi = buildAlarmPendingIntent(context, code, "", "", "", "", "");
                alarmManager.cancel(cancelPi);
                cancelPi.cancel();
            } catch (NumberFormatException ignored) {
            }
        }

        Set<String> activeCodes = new HashSet<>();
        String rawJson = prefs.getString(KEY_REMINDERS_JSON, "[]");
        try {
            JSONArray array = new JSONArray(rawJson);
            for (int i = 0; i < array.length(); i++) {
                JSONObject item = array.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                String id = item.optString("id", "");
                String name = item.optString("name", "").trim();
                String dose = item.optString("dose", "").trim();
                String time = item.optString("time", "").trim();
                String startDate = item.optString("startDate", "").trim();
                String endDate = item.optString("endDate", "").trim();

                if (id.isEmpty() || name.isEmpty() || !time.matches("^\\d{2}:\\d{2}$")) {
                    continue;
                }

                long triggerAtMillis = computeNextTriggerMillis(time, startDate, endDate);
                if (triggerAtMillis <= 0L) {
                    continue;
                }

                int requestCode = Math.abs(id.hashCode());
                PendingIntent pi = buildAlarmPendingIntent(context, requestCode, id, name, dose, time, endDate);
                scheduleSingleAlarm(alarmManager, triggerAtMillis, pi);
                activeCodes.add(String.valueOf(requestCode));
            }
        } catch (Exception ignored) {
        }

        prefs.edit().putStringSet(KEY_REQUEST_CODES, activeCodes).apply();
    }

    private static void scheduleSingleAlarm(AlarmManager alarmManager, long triggerAtMillis, PendingIntent pi) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (alarmManager.canScheduleExactAlarms()) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
        } else {
            alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
        }
    }

    private static PendingIntent buildAlarmPendingIntent(
            Context context,
            int requestCode,
            String id,
            String name,
            String dose,
            String time,
            String endDate) {
        Intent intent = new Intent(context, ReminderAlarmReceiver.class);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_REMINDER_ID, id);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_NAME, name);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_DOSE, dose);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_TIME, time);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_END_DATE, endDate);
        intent.putExtra(ReminderAlarmReceiver.EXTRA_NOTIFICATION_ID, requestCode);

        return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static long computeNextTriggerMillis(String time, String startDate, String endDate) {
        String[] parts = time.split(":");
        int hour = Integer.parseInt(parts[0]);
        int minute = Integer.parseInt(parts[1]);

        Calendar now = Calendar.getInstance();
        Calendar target = Calendar.getInstance();
        target.set(Calendar.HOUR_OF_DAY, hour);
        target.set(Calendar.MINUTE, minute);
        target.set(Calendar.SECOND, 0);
        target.set(Calendar.MILLISECOND, 0);

        Calendar startCal = parseDate(startDate);
        if (startCal != null) {
            startCal.set(Calendar.HOUR_OF_DAY, hour);
            startCal.set(Calendar.MINUTE, minute);
            startCal.set(Calendar.SECOND, 0);
            startCal.set(Calendar.MILLISECOND, 0);
            if (target.before(startCal)) {
                target.setTimeInMillis(startCal.getTimeInMillis());
            }
        }

        if (!target.after(now)) {
            target.add(Calendar.DAY_OF_MONTH, 1);
        }

        Calendar endCal = parseDate(endDate);
        if (endCal != null) {
            endCal.set(Calendar.HOUR_OF_DAY, 23);
            endCal.set(Calendar.MINUTE, 59);
            endCal.set(Calendar.SECOND, 59);
            if (target.after(endCal)) {
                return -1L;
            }
        }
        return target.getTimeInMillis();
    }

    private static Calendar parseDate(String isoDate) {
        if (isoDate == null || !isoDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            return null;
        }
        try {
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            sdf.setLenient(false);
            Date parsed = sdf.parse(isoDate);
            if (parsed == null) {
                return null;
            }
            Calendar cal = Calendar.getInstance();
            cal.setTime(parsed);
            return cal;
        } catch (ParseException ex) {
            return null;
        }
    }
}
