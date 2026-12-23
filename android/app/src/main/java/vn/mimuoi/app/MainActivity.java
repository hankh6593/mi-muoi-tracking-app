package vn.mimuoi.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    KidGuard kidGuard;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        kidGuard = new KidGuard(this);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        kidGuard.onResume();
    }

    @Override
    public void onPause() {
        super.onPause();
        kidGuard.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) kidGuard.onFocus();
    }

    @Override
    public void onDestroy() {
        kidGuard.destroy();
        super.onDestroy();
    }
}
