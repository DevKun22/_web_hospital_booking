import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';

/// Tab Thông báo của bác sĩ: lịch mới, hủy, người khám đã đến, kết quả duyệt đổi lịch. Chạm vào thông báo thì đánh dấu
/// đã đọc và mở màn liên quan (lịch hẹn hoặc lịch làm việc).
class DoctorNotificationsScreen extends ConsumerStatefulWidget {
  const DoctorNotificationsScreen({super.key});

  @override
  ConsumerState<DoctorNotificationsScreen> createState() =>
      _DoctorNotificationsScreenState();
}

class _DoctorNotificationsScreenState
    extends ConsumerState<DoctorNotificationsScreen> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      unawaited(
        ref.read(doctorNotificationsControllerProvider.notifier).load(),
      );
      ref.invalidate(doctorUnreadCountProvider);
    });
  }

  Future<void> _open(DoctorNotification item) async {
    final controller = ref.read(doctorNotificationsControllerProvider.notifier);
    try {
      await controller.markRead(item);
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.warning);
      }
    }
    final destination = item.destination;
    if (destination != null && mounted) {
      openScreen(GoRouter.of(context), destination);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(doctorNotificationsControllerProvider);
    final controller = ref.read(doctorNotificationsControllerProvider.notifier);
    final unread = ref.watch(doctorUnreadCountProvider).value ?? 0;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/doctor'),
        title: const Text('Thông báo'),
        actions: [
          if (unread > 0)
            TextButton(
              onPressed: () => unawaited(controller.markAllRead()),
              child: const Text('Đọc tất cả'),
            ),
        ],
      ),
      body: SafeArea(
        child: AppCatalogScaffold(
          embedded: true,
          title: 'Thông báo',
          onRefresh: () async {
            ref.invalidate(doctorUnreadCountProvider);
            await controller.load();
          },
          onLoadMore: controller.loadMore,
          pageStorageKey: const PageStorageKey('doctor-notifications-list'),
          itemCount: state.items.length,
          itemBuilder: (context, index) {
            final item = state.items[index];
            return Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: _NotificationCard(
                item: item,
                onTap: () => unawaited(_open(item)),
              ),
            );
          },
          footer: state.isLoadingMore
              ? const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.lg),
                  child: Center(child: CircularProgressIndicator()),
                )
              : null,
          children: [
            const SizedBox(height: AppSpacing.xs),
            Wrap(
              spacing: AppSpacing.xs,
              children: [
                AppFilterChip(
                  label: 'Tất cả',
                  selected: !state.filter,
                  onTap: () => unawaited(controller.load(filter: false)),
                ),
                AppFilterChip(
                  label: unread > 0 ? 'Chưa đọc ($unread)' : 'Chưa đọc',
                  selected: state.filter,
                  onTap: () => unawaited(controller.load(filter: true)),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            if (state.error != null && state.items.isNotEmpty) ...[
              AppErrorBanner(
                error: state.error!,
                onDismiss: controller.dismissError,
                onRetry: controller.load,
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            if (state.isLoading && state.items.isEmpty)
              ...List.generate(
                4,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: AppSpacing.xs),
                  child: AppLoadingSkeleton(height: 84),
                ),
              )
            else if (state.items.isEmpty && state.error != null)
              AppLoadFailure(
                inline: true,
                error: state.error!,
                onRetry: controller.load,
              )
            else if (state.items.isEmpty)
              AppEmptyState(
                icon: Icons.notifications_none_outlined,
                title: state.filter
                    ? 'Không còn thông báo chưa đọc'
                    : 'Chưa có thông báo',
                message:
                    'Lịch mới, lịch hủy và kết quả duyệt đổi lịch sẽ hiện ở đây.',
              ),
          ],
        ),
      ),
    );
  }
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({required this.item, required this.onTap});

  final DoctorNotification item;
  final VoidCallback onTap;

  IconData get _icon => switch (item.type) {
    'APPOINTMENT_CREATED' => Icons.event_available_outlined,
    'APPOINTMENT_CANCELLED' => Icons.event_busy_outlined,
    'APPOINTMENT_RESCHEDULED' => Icons.update_outlined,
    'APPOINTMENT_CHECKED_IN' => Icons.how_to_reg_outlined,
    'APPOINTMENT_COMPLETED' => Icons.task_alt_outlined,
    'SCHEDULE_REQUEST_CREATED' ||
    'SCHEDULE_REQUEST_REVIEWED' => Icons.calendar_month_outlined,
    _ => Icons.notifications_none_outlined,
  };

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      onTap: onTap,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(_icon, color: item.isRead ? colors.muted : colors.primary),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.title,
                  style: item.isRead
                      ? text.titleSmall?.copyWith(color: colors.textSoft)
                      : text.titleSmall,
                ),
                if (item.body.isNotEmpty)
                  Text(
                    item.body,
                    style: text.bodyMedium?.copyWith(color: colors.textSoft),
                  ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  formatRelativeVietnamTime(item.publishedAt),
                  style: text.bodySmall?.copyWith(color: colors.muted),
                ),
              ],
            ),
          ),
          if (!item.isRead)
            Container(
              width: 10,
              height: 10,
              margin: const EdgeInsets.only(top: AppSpacing.xxs),
              decoration: BoxDecoration(
                color: colors.primary,
                shape: BoxShape.circle,
              ),
            ),
        ],
      ),
    );
  }
}
