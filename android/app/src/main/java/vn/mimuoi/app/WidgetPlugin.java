package vn.mimuoi.app;

import android.content.Context;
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
}
