package vn.mimuoi.app;

import android.app.Activity;
import android.content.Context;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bản web gửi nội dung bảng Hôm nay xuống để widget hiển thị. */
@CapacitorPlugin(name = "MMWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        JSObject d = call.getData();
        Context c = getContext();
        c.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit().putString("data", d.toString()).apply();
        TodayWidget.refreshAll(c);
        call.resolve();
    }

    /** true khi app được build kèm google-services.json (có Firebase để nhận thông báo đẩy). */
    @PluginMethod
    public void hasFirebase(PluginCall call) {
        Context c = getContext();
        int id = c.getResources().getIdentifier("google_app_id", "string", c.getPackageName());
        JSObject r = new JSObject();
        r.put("ok", id != 0);
        call.resolve(r);
    }

    /** Khóa cho bé chơi: ghim app (không vuốt ra Home/đa nhiệm được) + ẩn thanh điều hướng. */
    @PluginMethod
    public void kidLock(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final Activity a = getActivity();
        a.runOnUiThread(() -> {
            WindowInsetsControllerCompat w = WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
            try {
                if (on) {
                    w.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    w.hide(WindowInsetsCompat.Type.systemBars());
                    a.startLockTask();
                } else {
                    a.stopLockTask();
                    w.show(WindowInsetsCompat.Type.systemBars());
                }
            } catch (Exception e) { /* máy không cho ghim: vẫn ẩn thanh điều hướng */ }
            call.resolve();
        });
    }
}
