# Tài nguyên thương hiệu DevKunCare (mobile)

Bộ nhận diện DK (Brand Kit): màu chính `#0369A1`, phụ `#0D9488`, navy `#12334B`. Logo là vector đã chuyển chữ thành đường nên không phụ thuộc font.

| Tệp | Dùng ở |
| --- | --- |
| `logo-horizontal` | logo ngang trên nền sáng |
| `logo-light` | logo ngang trắng trên nền đậm hoặc giao diện tối |
| `logo-full` / `logo-full-light` | logo đứng kèm khẩu hiệu (màn hình đăng nhập), bản trắng cho nền đậm |
| `logo-icon` / `logo-icon-light` | biểu tượng DK (khóa ứng dụng, thẻ khám số, tài khoản) |
| `app-icon.png` | biểu tượng ứng dụng 1024 px (nguồn cho cửa hàng ứng dụng) |
| `adaptive-foreground.*` | nguồn của biểu tượng thích ứng Android |

Mỗi logo có bản `.svg` (nguồn) và `.png` (dùng trong ứng dụng, không cần thêm thư viện SVG). Dùng widget `AppBrandLogo`/`AppBrandMark` (`lib/core/widgets/app_brand_mark.dart`), không gọi đường dẫn trực tiếp.

Biểu tượng Android khớp với:

- `android/app/src/main/res/drawable/ic_launcher_foreground.xml` và `ic_launcher_monochrome.xml` (vector dựng từ `adaptive-foreground.svg`), nền `ic_launcher_background` = `#0369A1`.
- `android/app/src/main/res/mipmap-*/ic_launcher.png`: biểu tượng dự phòng cho Android dưới 8.0 (minSdk 24).
