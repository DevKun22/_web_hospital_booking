import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';

/// Biến thể logo DevKunCare (Brand Kit): ngang, đứng đầy đủ kèm khẩu hiệu, và biểu tượng DK.
enum AppBrandLogoVariant {
  horizontal('logo-horizontal', 'logo-light', 631 / 120),
  full('logo-full', 'logo-full-light', 428 / 258),
  icon('logo-icon', 'logo-icon-light', 1);

  const AppBrandLogoVariant(this._onLight, this._onDark, this.aspectRatio);

  final String _onLight;
  final String _onDark;

  /// Tỷ lệ rộng / cao gốc của tệp, giữ nguyên khi hiển thị (không kéo giãn).
  final double aspectRatio;

  String asset({required bool onDark}) =>
      'assets/brand/${onDark ? _onDark : _onLight}.png';
}

/// Logo DevKunCare từ tài nguyên thương hiệu. Tự chọn bản trắng khi giao diện tối
/// (hoặc khi đặt trên nền màu đậm qua [onDark]); chỉ cần đặt chiều cao hoặc chiều rộng.
class AppBrandLogo extends StatelessWidget {
  const AppBrandLogo({
    super.key,
    this.variant = AppBrandLogoVariant.horizontal,
    this.height,
    this.width,
    this.onDark,
  }) : assert(
         (height != null) != (width != null),
         'Đặt chiều cao hoặc chiều rộng, không đặt cả hai (tỷ lệ logo phải giữ nguyên).',
       );

  final AppBrandLogoVariant variant;
  final double? height;
  final double? width;

  /// Null: theo giao diện hiện tại. True: luôn dùng bản trắng (nền đậm, ví dụ thẻ khám số).
  final bool? onDark;

  @override
  Widget build(BuildContext context) {
    final dark = onDark ?? Theme.of(context).brightness == Brightness.dark;
    final w = width ?? height! * variant.aspectRatio;
    final h = height ?? width! / variant.aspectRatio;
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return Semantics(
      image: true,
      label: AppBrand.name,
      child: ExcludeSemantics(
        child: SizedBox(
          width: w,
          height: h,
          child: Image.asset(
            variant.asset(onDark: dark),
            fit: BoxFit.contain,
            filterQuality: FilterQuality.high,
            cacheWidth: (w * dpr).ceil(),
          ),
        ),
      ),
    );
  }
}

/// Biểu tượng DK vuông (không nền), dùng ở màn hình đăng nhập, khóa ứng dụng, thẻ khám số, tài khoản.
class AppBrandMark extends StatelessWidget {
  const AppBrandMark({super.key, this.size = 48, this.onDark});

  final double size;
  final bool? onDark;

  @override
  Widget build(BuildContext context) => AppBrandLogo(
    variant: AppBrandLogoVariant.icon,
    height: size,
    onDark: onDark,
  );
}
