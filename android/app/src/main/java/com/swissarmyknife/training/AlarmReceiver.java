package com.swissarmyknife.training;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.util.Log;
import androidx.core.app.NotificationCompat;

/** 예약 시각에 앱 상태와 관계없이 실행되어 소리·진동 알림을 띄운다. */
public class AlarmReceiver extends BroadcastReceiver {

    private static final int NOTIFICATION_ID = 1;

    @Override
    public void onReceive(Context context, Intent intent) {
        boolean visible = MainActivity.visible;
        Log.i("ArmyKnife", "fired kind=" + intent.getStringExtra("kind") + " tone=" + intent.getStringExtra("tone") + " delayMs=" + (System.currentTimeMillis() - intent.getLongExtra("at", 0)) + " visible=" + visible);
        if (visible) return;
        boolean sound = intent.getBooleanExtra("sound", true);
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        String tone = intent.getStringExtra("tone");
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(context, channel(context, tone == null ? "end" : tone, sound, vibrate))
            .setSmallIcon(R.drawable.ic_barbell)
            .setContentTitle(intent.getStringExtra("title"))
            .setContentText(intent.getStringExtra("body"))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build();
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        nm.cancel(NOTIFICATION_ID); // 이전 알림을 지워야 매번 소리가 다시 난다.
        nm.notify(NOTIFICATION_ID, n);
    }

    /** 채널의 소리·진동은 만든 뒤 바꿀 수 없어 조합별로 채널을 둔다. */
    private static String channel(Context c, String tone, boolean sound, boolean vibrate) {
        String label;
        int raw;
        long[] pattern;
        switch (tone) {
            case "start": label = "세트 시작"; raw = R.raw.tone_start; pattern = new long[] { 0, 300, 120, 300, 120, 300 }; break;
            case "lead10": label = "시작 10초 전"; raw = R.raw.tone_lead10; pattern = new long[] { 0, 120 }; break;
            case "lead5": label = "시작 5초 전"; raw = R.raw.tone_lead5; pattern = new long[] { 0, 120, 100, 120 }; break;
            default: tone = "end"; label = "수행시간 종료"; raw = R.raw.tone_end; pattern = new long[] { 0, 600 };
        }
        String id = tone + (sound ? "_sound" : "") + (vibrate ? "_vibrate" : "");
        String name = label + (sound ? " · 소리" : "") + (vibrate ? " · 진동" : "");
        NotificationChannel ch = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        if (sound) {
            Uri uri = Uri.parse("android.resource://" + c.getPackageName() + "/" + raw);
            ch.setSound(uri, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        } else ch.setSound(null, null);
        ch.enableVibration(vibrate);
        if (vibrate) ch.setVibrationPattern(pattern);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        return id;
    }
}
