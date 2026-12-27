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

/// Một banner đầu trang chủ: chữ bên trái, ảnh bên phải nên chữ không đè lên ảnh.
class HomeHeroBanner extends StatelessWidget {
  const HomeHeroBanner({required this.banner, super.key});

  final HomeBanner banner;

  void _open(BuildContext context, String screen) => screen == '/booking'
      ? openBookingFromCurrentRoute(context, screen)
      : context.push(screen);

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final image = banner.image;
    final screen = _screens[banner.linkUrl];
    final label = banner.linkLabel;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppPalette.heroDeep, AppPalette.heroMid],
        ),
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            flex: 3,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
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
                    Flexible(
                      child: Text(
                        subtitle,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: text.bodySmall?.copyWith(
                          color: AppPalette.onHeroMuted,
                        ),
                      ),
                    ),
                  ],
                  if (screen != null && label != null) ...[
                    const SizedBox(height: AppSpacing.sm),
                    FilledButton(
                      key: ValueKey('home-hero-action-${banner.id}'),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 34),
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
                        backgroundColor: AppPalette.onHero,
                        foregroundColor: AppPalette.heroDeep,
                        textStyle: const TextStyle(
                          fontWeight: AppFontWeight.strong,
                        ),
                      ),
                      onPressed: () => _open(context, screen),
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          if (image != null && image.isNotEmpty)
            Expanded(flex: 2, child: _BannerImage(url: image)),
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
