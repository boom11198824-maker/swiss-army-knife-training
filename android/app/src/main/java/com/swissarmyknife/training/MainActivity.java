package com.swissarmyknife.training;

import android.app.NotificationManager;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** 화면에 보이는 동안에는 웹 화면이 직접 소리를 내므로 시스템 알림을 띄우지 않는다. */
    static volatile boolean visible = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TimerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onStart() {
        super.onStart();
        visible = true;
        getSystemService(NotificationManager.class).cancelAll();
    }

    @Override
    public void onStop() {
        visible = false;
        super.onStop();
    }
}
