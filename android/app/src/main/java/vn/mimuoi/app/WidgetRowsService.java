package vn.mimuoi.app;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.text.Html;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.graphics.Typeface;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Các dòng của widget. Mỗi dòng: [nhãn, nhãn phụ, ô Mì, ô Muối]; mỗi ô: [trạng thái, chữ chính, chữ phụ].
 * Trạng thái: d đã ăn, w chưa tới giờ, l quá giờ chưa ghi, a bệnh, b nổi bật, n thường.
 */
public class WidgetRowsService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Rows(getApplicationContext());
    }

    static class Rows implements RemoteViewsFactory {
        private final Context c;
        private List<JSONArray> rows = new ArrayList<>();

        Rows(Context c) { this.c = c; }

        @Override public void onCreate() { }
        @Override public void onDestroy() { rows = new ArrayList<>(); }

        @Override
        public void onDataSetChanged() {
            List<JSONArray> out = new ArrayList<>();
            JSONObject d = TodayWidget.today(c);
            if (d != null) {
                JSONArray a = d.optJSONArray("rows");
                if (a != null) {
                    for (int i = 0; i < a.length(); i++) if (a.optJSONArray(i) != null) out.add(a.optJSONArray(i));
                } else {
                    fromHtml(d, out);
                }
            }
            rows = out;
        }

        /** Dữ liệu kiểu cũ (mỗi bé một đoạn HTML): vẫn hiện được, chỉ là không có cột giờ. */
        private static void fromHtml(JSONObject d, List<JSONArray> out) {
            String[] mi = d.optString("mi").split("<br>"), mu = d.optString("muoi").split("<br>");
            for (int i = 0; i < Math.max(mi.length, mu.length); i++) {
                out.add(new JSONArray().put("").put("").put(old(mi, i)).put(old(mu, i)));
            }
        }

        private static JSONArray old(String[] a, int i) {
            String t = i < a.length ? Html.fromHtml(a[i], Html.FROM_HTML_MODE_COMPACT).toString().trim() : "";
            return new JSONArray().put("n").put(t).put("");
        }

        @Override public int getCount() { return rows.size(); }

        @Override
        public RemoteViews getViewAt(int i) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_row);
            if (i < 0 || i >= rows.size()) return v;
            JSONArray r = rows.get(i);
            v.setTextViewText(R.id.r_label, r.optString(0));
            sub(v, R.id.r_label_s, r.optString(1));
            cell(v, r.optJSONArray(2), R.id.r_mi, R.id.r_mi_s);
            cell(v, r.optJSONArray(3), R.id.r_muoi, R.id.r_muoi_s);
            v.setOnClickFillInIntent(R.id.r_root, new Intent());
            return v;
        }

        private void cell(RemoteViews v, JSONArray a, int main, int sub) {
            String st = a == null ? "" : a.optString(0), t = a == null ? "" : a.optString(1);
            boolean bold = "d".equals(st) || "b".equals(st);
            SpannableString s = new SpannableString(t);
            if (bold) s.setSpan(new StyleSpan(Typeface.BOLD), 0, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(main, s);
            int col = "d".equals(st) ? R.color.w_ok : "l".equals(st) || "a".equals(st) ? R.color.w_late : "w".equals(st) ? R.color.w_mute : R.color.w_text;
            // Android 12+: để launcher tự chọn màu sáng/tối; máy cũ thì lấy màu lúc vẽ
            if (Build.VERSION.SDK_INT >= 31) v.setColor(main, "setTextColor", col);
            else v.setTextColor(main, c.getColor(col));
            sub(v, sub, a == null ? "" : a.optString(2));
        }

        private static void sub(RemoteViews v, int id, String t) {
            v.setTextViewText(id, t);
            v.setViewVisibility(id, t.isEmpty() ? View.GONE : View.VISIBLE);
        }

        @Override public RemoteViews getLoadingView() { return new RemoteViews(c.getPackageName(), R.layout.widget_row); }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int i) { return i; }
        @Override public boolean hasStableIds() { return false; }
    }
}
