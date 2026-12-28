package com.swissarmyknife.training;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "Timer", permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class TimerPlugin extends Plugin {

    private static final int SLOTS = 64;

    private TextToSpeech tts;
    private boolean ttsReady;

    /** 폰에 설치된 음성으로 읽는다. 한국어 음성이 없으면 조용히 넘어간다. */
    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (tts == null) tts = new TextToSpeech(getContext(), (status) -> {
            if (status != TextToSpeech.SUCCESS) return;
            ttsReady = tts.setLanguage(Locale.KOREAN) >= TextToSpeech.LANG_AVAILABLE;
            say(text);
        });
        else say(text);
        call.resolve();
    }

    private void say(String text) {
        if (ttsReady) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "guide");
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
    }

    private PendingIntent slot(int i, JSONObject e) {
        Context c = getContext();
        Intent in = new Intent(c, AlarmReceiver.class);
        if (e != null) in.putExtra("at", e.optLong("at")).putExtra("kind", e.optString("kind")).putExtra("tone", e.optString("tone")).putExtra("title", e.optString("title"))
            .putExtra("body", e.optString("body")).putExtra("sound", e.optBoolean("sound", true)).putExtra("vibrate", e.optBoolean("vibrate", true));
        return PendingIntent.getBroadcast(c, i, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void setAlarm(AlarmManager am, long at, PendingIntent pi) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
            // 알람시계로 등록하면 절전(Doze) 상태에서도 정시에 울린다.
            PendingIntent show = PendingIntent.getActivity(getContext(), 0, new Intent(getContext(), MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);
        } else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    /** 앞으로 울릴 알림 전체를 새 목록으로 바꾼다. 빈 목록이면 모두 취소한다. */
    @PluginMethod
    public void set(PluginCall call) {
        AlarmManager am = getContext().getSystemService(AlarmManager.class);
        JSArray events = call.getArray("events", new JSArray());
        try {
            for (int i = 0; i < SLOTS; i++) {
                if (i < events.length()) {
                    JSONObject e = events.getJSONObject(i);
                    setAlarm(am, e.getLong("at"), slot(i, e));
                } else am.cancel(slot(i, null));
            }
            call.resolve();
        } catch (JSONException | SecurityException ex) {
            call.reject(ex.getMessage());
        }
    }

    /** 잠금 화면 알림 시험. 운동 타이머와 별도 자리를 쓴다. */
    @PluginMethod
    public void test(PluginCall call) {
        setAlarm(getContext().getSystemService(AlarmManager.class), call.getData().optLong("at"), slot(100, call.getData()));
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        AlarmManager am = getContext().getSystemService(AlarmManager.class);
        JSObject r = new JSObject();
        r.put("notifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        r.put("exact", Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms());
        r.put("battery", getContext().getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    @PluginMethod
    public void askNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) status(call);
        else requestPermissionForAlias("notifications", call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        status(call);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri pkg = Uri.parse("package:" + getContext().getPackageName());
        Intent in = "battery".equals(call.getString("page"))
            ? new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg)
            : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        getActivity().startActivity(in);
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    /** 저장 위치를 사용자가 고르는 파일 저장 */
    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent in = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        startActivityForResult(call, in, "saved");
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            out.write(call.getString("data", "").getBytes(StandardCharsets.UTF_8));
            r.put("saved", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
