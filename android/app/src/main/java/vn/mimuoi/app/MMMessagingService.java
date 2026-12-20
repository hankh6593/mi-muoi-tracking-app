package vn.mimuoi.app;

import android.content.Context;
import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Nhận FCM: tin "widget" thì cập nhật widget ngay cả khi app đang tắt; còn lại để plugin xử lý. */
public class MMMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage msg) {
        String type = msg.getData().get("type");
        if ("widget".equals(type)) {
            String payload = msg.getData().get("payload");
            if (payload != null) {
                getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit().putString("data", payload).apply();
                TodayWidget.refreshAll(this);
            }
            return;
        }
        super.onMessageReceived(msg);
    }
}
