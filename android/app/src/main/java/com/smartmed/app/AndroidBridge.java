package com.smartmed.app;

import android.content.Context;
import android.content.Intent;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

/**
 * JavaScript bridge connecting the WebView app to native Android local notifications and storage.
 */
public class AndroidBridge {
    private final Context context;

    public AndroidBridge(Context context) {
        this.context = context.getApplicationContext();
    }

    @JavascriptInterface
    public void syncReminders(String remindersJson) {
        ReminderScheduler.saveAndScheduleAll(context, remindersJson);
    }

    @JavascriptInterface
    public String getPersistedReminders() {
        return ReminderScheduler.loadSavedRemindersJson(context);
    }

    @JavascriptInterface
    public void showNotificationNow(String title, String body) {
        int id = (int) (System.currentTimeMillis() & 0x7fffffff);
        NotificationHelper.showReminderNotification(
                context,
                id,
                title != null ? title : "Smart Medicine Reminder",
                body != null ? body : "Scheduled medicine alert"
        );
    }

    @JavascriptInterface
    public void shareBackupJson(String jsonContent) {
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType("application/json");
        shareIntent.putExtra(Intent.EXTRA_SUBJECT, "Smart Medicine Reminder Backup");
        shareIntent.putExtra(Intent.EXTRA_TEXT, jsonContent != null ? jsonContent : "{}");
        Intent chooser = Intent.createChooser(shareIntent, "Export Medicine Backup");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(chooser);
    }

    @JavascriptInterface
    public void showNativeToast(String message) {
        if (message != null && !message.isEmpty()) {
            Toast.makeText(context, message, Toast.LENGTH_SHORT).show();
        }
    }
}
