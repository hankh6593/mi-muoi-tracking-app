# Sổ tay Mì Muối (web + Android)

- `app/index.html`: giao diện app (cùng mã với bản artifact trong Claude).
- `src/shim.js`: lớp kết nối Supabase thay cho runtime của Claude (đăng nhập, đồng bộ, ảnh, thông báo, nút SOS).
- `build.mjs`: ghép shim vào `app/index.html` → `www/` (bản web).
- `android/`: project Capacitor. Mỗi lần push lên `main`, GitHub Actions đưa `www/` lên GitHub Pages (nhánh `gh-pages`); APK được build ở đây nếu repo có secret khóa ký, nếu không thì build bằng `build-apk.sh`.
- `supabase/`: edge function.

Dữ liệu của bé nằm ở Supabase (phải đăng nhập), không nằm trong repo này.
