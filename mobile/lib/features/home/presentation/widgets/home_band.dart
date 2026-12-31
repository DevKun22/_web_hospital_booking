import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_icon.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

const double _controlSize = 48;

/// Dải đầu Trang chủ nền sáng: logo thương hiệu và chuông (khi đã đăng nhập), khẩu hiệu, ô tìm kiếm có nút hỏi Kun.
class HomeBand extends StatelessWidget {
  const HomeBand({
    super.key,
    required this.showBell,
    required this.unreadNotificationCount,
    required this.onSearch,
    required this.onAsk,
    required this.onNotifications,
  });

  final bool showBell;
  final int unreadNotificationCount;
  final VoidCallback onSearch;
  final VoidCallback onAsk;
  final VoidCallback onNotifications;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [colors.primarySoft, colors.canvas],
        ),
      ),
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.md,
          MediaQuery.paddingOf(context).top + AppSpacing.sm,
          AppSpacing.md,
          AppSpacing.xxs,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: AppBrandLogo(height: 32),
                  ),
                ),
                if (showBell)
                  _BellButton(
                    unreadCount: unreadNotificationCount,
                    onTap: onNotifications,
                  ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              'Chăm sóc sức khỏe\nmọi lúc, mọi nơi',
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                color: colors.ink,
                fontWeight: AppFontWeight.bold,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            SizedBox(
              height: _controlSize,
              child: HomeSearchPill(onSearch: onSearch, onAsk: onAsk),
            ),
          ],
        ),
      ),
    );
  }
}

/// Hàng tìm kiếm của thanh thu gọn khi cuộn: ô tìm và chuông.
class HomeSearchRow extends StatelessWidget {
  const HomeSearchRow({
    super.key,
    required this.showBell,
    required this.unreadNotificationCount,
    required this.onSearch,
    required this.onAsk,
    required this.onNotifications,
  });

  final bool showBell;
  final int unreadNotificationCount;
  final VoidCallback onSearch;
  final VoidCallback onAsk;
  final VoidCallback onNotifications;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: HomeSearchPill(onSearch: onSearch, onAsk: onAsk),
      ),
      if (showBell) ...[
        const SizedBox(width: AppSpacing.xs),
        _BellButton(
          unreadCount: unreadNotificationCount,
          onTap: onNotifications,
        ),
      ],
    ],
  );
}

class HomeSearchPill extends StatelessWidget {
  const HomeSearchPill({
    super.key,
    required this.onSearch,
    required this.onAsk,
  });

  final VoidCallback onSearch;
  final VoidCallback onAsk;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Material(
      color: colors.surface,
      shape: StadiumBorder(side: BorderSide(color: colors.border)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('home-search-button'),
        onTap: onSearch,
        child: Padding(
          padding: const EdgeInsets.only(
            left: AppSpacing.md,
            right: AppSpacing.xxs,
          ),
          child: Row(
            children: [
              Icon(Icons.search_outlined, color: colors.primary, size: 24),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  'Tìm bác sĩ, khoa, gói',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(
                    context,
                  ).textTheme.bodyMedium?.copyWith(color: colors.muted),
                ),
              ),
              Tooltip(
                message: 'Hỏi Kun',
                child: InkResponse(
                  key: const Key('home-ask-kun-button'),
                  onTap: onAsk,
                  radius: 22,
                  child: Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: colors.careSoft,
                      shape: BoxShape.circle,
                    ),
                    child: Center(
                      child: KunMark(size: 21, color: colors.care),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BellButton extends StatelessWidget {
  const _BellButton({required this.unreadCount, required this.onTap});

  final int unreadCount;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Material(
          color: colors.surface,
          shape: CircleBorder(side: BorderSide(color: colors.border)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Tooltip(
              message: unreadCount == 0
                  ? 'Thông báo'
                  : '$unreadCount thông báo chưa đọc',
              child: SizedBox.square(
                dimension: _controlSize,
                child: AppIcon(
                  Icons.notifications_none_outlined,
                  color: colors.primary,
                  size: 22,
                ),
              ),
            ),
          ),
        ),
        if (unreadCount > 0)
          Positioned(
            right: -2,
            top: -2,
            child: IgnorePointer(
              child: Container(
                constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xxs),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.error,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                  border: Border.all(color: colors.surface, width: 1.5),
                ),
                alignment: Alignment.center,
                child: Text(
                  unreadCount > 99 ? '99+' : '$unreadCount',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: Theme.of(context).colorScheme.onError,
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
