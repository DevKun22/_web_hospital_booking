import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';

/// Màn trong app ứng với trang banner được mở tới. Danh sách trang do máy chủ quy định, chung với web.
const _screens = {
  '/dat-lich': '/booking',
  '/goi-kham': '/packages',
  '/bac-si': '/doctors',
  '/chuyen-khoa': '/departments',
  '/kien-thuc': '/articles',
};

/// Cách xếp banner theo bề rộng thật của khung và cỡ chữ của máy; mọi banner trong một lượt chiếu dùng chung
/// nên chuyển banner không làm phần bên dưới nhảy.
class HomeHeroLayout {
  const HomeHeroLayout._({
    required this.beside,
    required this.buttonBelow,
    required this.imageHeight,
    required this.copyHeight,
  });

  factory HomeHeroLayout.of(
    BuildContext context, {
    required double width,
    required bool hasImage,
  }) {
    final scaler = MediaQuery.textScalerOf(context);
    // Màn rộng: chữ trái, ảnh phải như web trên máy tính. Màn hẹp: ảnh trên, chữ dưới.
    final beside = width >= 600;
    final buttonBelow = beside || scaler.scale(10) > 12;
    final lines = 2 * AppSpacing.md + scaler.scale(92);
    return HomeHeroLayout._(
      beside: beside,
      buttonBelow: buttonBelow,
      imageHeight: hasImage
          ? (beside ? width / 2 : width) / AppMediaRatio.wide
          : 0,
      copyHeight: buttonBelow ? lines + scaler.scale(20) + 28 : lines,
    );
  }

  /// Ảnh nằm cạnh chữ thay vì phía trên.
  final bool beside;

  /// Nút xuống dòng riêng thay vì nằm cạnh chữ.
  final bool buttonBelow;
  final double imageHeight;
  final double copyHeight;

  double get height => beside
      ? (imageHeight > copyHeight ? imageHeight : copyHeight)
      : imageHeight + copyHeight;
}

/// Một banner đầu trang chủ: ảnh đủ khung 16:9, chữ nằm ngoài ảnh; bấm vào đâu trên banner cũng mở trang đích, như web.
class HomeHeroBanner extends StatelessWidget {
  const HomeHeroBanner({required this.banner, required this.layout, super.key});

  final HomeBanner banner;
  final HomeHeroLayout layout;

  void _open(BuildContext context, String screen) => screen == '/booking'
      ? openBookingFromCurrentRoute(context, screen)
      : context.push(screen);

  @override
  Widget build(BuildContext context) {
    final image = banner.image;
    final screen = _screens[banner.linkUrl];
    final hasImage = image != null && image.isNotEmpty;
    final copy = _BannerCopy(
      banner: banner,
      buttonBelow: layout.buttonBelow,
      onOpen: screen == null ? null : () => _open(context, screen),
    );
    return GestureDetector(
      // Trình đọc màn hình đã có nút bên trong, không đọc thêm cả khung.
      excludeFromSemantics: true,
      behavior: HitTestBehavior.opaque,
      onTap: screen == null ? null : () => _open(context, screen),
      child: Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [AppPalette.heroDeep, AppPalette.heroMid],
          ),
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        child: layout.beside
            ? Row(
                children: [
                  Expanded(child: copy),
                  if (hasImage)
                    Expanded(
                      child: SizedBox(
                        height: layout.imageHeight,
                        child: _BannerImage(url: image),
                      ),
                    ),
                ],
              )
            : Column(
                children: [
                  if (hasImage)
                    SizedBox(
                      width: double.infinity,
                      height: layout.imageHeight,
                      child: _BannerImage(url: image),
                    ),
                  Expanded(child: copy),
                ],
              ),
      ),
    );
  }
}

class _BannerCopy extends StatelessWidget {
  const _BannerCopy({
    required this.banner,
    required this.buttonBelow,
    required this.onOpen,
  });

  final HomeBanner banner;
  final bool buttonBelow;
  final VoidCallback? onOpen;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final label = banner.linkLabel;
    final words = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          banner.title,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: text.titleMedium?.copyWith(color: AppPalette.onHero),
        ),
        if (banner.subtitle case final subtitle?) ...[
          const SizedBox(height: AppSpacing.hair),
          Text(
            subtitle,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: text.bodySmall?.copyWith(color: AppPalette.onHeroMuted),
          ),
        ],
      ],
    );
    final button = onOpen == null || label == null
        ? null
        : FilledButton(
            key: ValueKey('home-hero-action-${banner.id}'),
            style: FilledButton.styleFrom(
              minimumSize: const Size(0, 34),
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
              backgroundColor: AppPalette.onHero,
              foregroundColor: AppPalette.heroDeep,
              textStyle: const TextStyle(fontWeight: AppFontWeight.strong),
            ),
            onPressed: onOpen,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Flexible(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: AppSpacing.xxs),
                const Icon(Icons.arrow_forward_outlined, size: 16),
              ],
            ),
          );
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: buttonBelow
          ? Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                words,
                if (button != null) ...[
                  const SizedBox(height: AppSpacing.xs),
                  button,
                ],
              ],
            )
          : Row(
              children: [
                Expanded(child: words),
                if (button != null) ...[
                  const SizedBox(width: AppSpacing.sm),
                  button,
                ],
              ],
            ),
    );
  }
}

class _BannerImage extends StatelessWidget {
  const _BannerImage({required this.url});

  final String url;

  @override
  Widget build(BuildContext context) {
    // Ảnh ngang được cắt theo chiều cao khung, nên giải mã theo bề rộng màn là đủ nét.
    final cacheWidth =
        (MediaQuery.sizeOf(context).width *
                MediaQuery.devicePixelRatioOf(context))
            .ceil()
            .clamp(1, 4096);
    return Image(
      image: ResizeImage.resizeIfNeeded(
        cacheWidth,
        null,
        CachedNetworkImageProvider(url),
      ),
      fit: BoxFit.cover,
      filterQuality: FilterQuality.medium,
      // Ảnh hiện dần khi giải mã xong, không nháy từ nền trống sang ảnh.
      frameBuilder: (context, child, frame, wasSynchronouslyLoaded) =>
          AnimatedOpacity(
            opacity: frame == null && !wasSynchronouslyLoaded ? 0 : 1,
            duration: AppMotion.responsive(context, AppMotion.deliberate),
            curve: Curves.easeOut,
            child: child,
          ),
      errorBuilder: (_, _, _) => const SizedBox.shrink(),
    );
  }
}
