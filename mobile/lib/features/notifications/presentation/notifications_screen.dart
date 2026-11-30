import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/notification_type_visuals.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/notifications/application/notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/patient_notification.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/widgets/notification_list_widgets.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/widgets/notification_push_cards.dart';

enum _NotificationFilter {
  all('Tất cả'),
  unread('Chưa đọc'),
  appointment('Lịch hẹn');

  const _NotificationFilter(this.label);

  final String label;

  bool matches(PatientNotification item) => switch (this) {
    _NotificationFilter.all => true,
    _NotificationFilter.unread => !item.isRead,
    _NotificationFilter.appointment => item.type.apiValue.startsWith(
      'APPOINTMENT',
    ),
  };
}

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key, this.embeddedInMainNavigation = false});

  final bool embeddedInMainNavigation;

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen>
    with WidgetsBindingObserver {
  _NotificationFilter _filter = _NotificationFilter.all;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref
          .read(pushNotificationsControllerProvider.notifier)
          .refreshPermission();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(notificationsControllerProvider);
    final controller = ref.read(notificationsControllerProvider.notifier);
    final pushState = ref.watch(pushNotificationsControllerProvider);
    final visible = state.items.where(_filter.matches).toList(growable: false);

    final content = Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: !widget.embeddedInMainNavigation,
        leading: widget.embeddedInMainNavigation
            ? null
            : const AppRouteBackButton(fallbackLocation: '/home'),
        title: const Text('Thông báo'),
        actions: [
          IconButton(
            tooltip: 'Tùy chọn thông báo',
            onPressed: () => context.push('/notification-settings'),
            icon: const Icon(Icons.tune_outlined),
          ),
          if (state.unreadCount > 0 || state.isMarkingAllRead)
            TextButton(
              onPressed: state.isMarkingAllRead ? null : controller.markAllRead,
              child: state.isMarkingAllRead
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Đọc tất cả'),
            ),
          const SizedBox(width: AppSpacing.xs),
        ],
      ),
      body: AppSwipeTabs<_NotificationFilter>(
        animateChild: false,
        items: _NotificationFilter.values,
        selected: _filter,
        onChanged: (value) => setState(() => _filter = value),
        child: SafeArea(
          child: state.isInitialLoading && !state.hasItems
              ? const NotificationsLoading()
              : RefreshIndicator(
                  onRefresh: controller.refresh,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.xs,
                      AppSpacing.md,
                      widget.embeddedInMainNavigation
                          ? appMainContentBottomInset
                          : AppSpacing.xl,
                    ),
                    children: [
                      if (!pushState.isCheckingPermission &&
                          !pushState.isAllowed) ...[
                        NotificationPushPermissionCard(state: pushState),
                        const SizedBox(height: AppSpacing.sm),
                      ] else if (pushState.isAllowed &&
                          (!pushState.isTokenRegistered ||
                              pushState.isRegisteringToken)) ...[
                        NotificationPushSyncCard(state: pushState),
                        const SizedBox(height: AppSpacing.sm),
                      ],
                      NotificationInboxOverview(
                        unreadCount: state.unreadCount,
                        total: state.total,
                      ),
                      if (state.hasItems) ...[
                        const SizedBox(height: AppSpacing.xs),
                        AppFilterTabs<_NotificationFilter>(
                          items: _NotificationFilter.values,
                          selected: _filter,
                          labelOf: (item) => item.label,
                          onChanged: (value) => setState(() => _filter = value),
                        ),
                      ],
                      if (state.error != null) ...[
                        const SizedBox(height: AppSpacing.md),
                        AppErrorBanner(
                          error: state.error!,
                          onDismiss: controller.dismissError,
                        ),
                      ],
                      if (state.isRefreshing) ...[
                        const SizedBox(height: AppSpacing.sm),
                        const LinearProgressIndicator(minHeight: 2),
                      ],
                      if (!state.hasItems) ...[
                        const SizedBox(height: AppSpacing.xl),
                        AppEmptyState(
                          icon: Icons.notifications_none_outlined,
                          title: state.error == null
                              ? 'Chưa có thông báo'
                              : 'Chưa tải được hộp thư',
                          message: state.error == null
                              ? 'Xác nhận, thay đổi và lời nhắc lịch khám sẽ được lưu tại đây.'
                              : 'Kiểm tra kết nối mạng rồi thử tải lại.',
                          action: OutlinedButton.icon(
                            onPressed: state.error == null
                                ? () =>
                                      context.push('/notification-appointments')
                                : controller.refresh,
                            icon: Icon(
                              state.error == null
                                  ? Icons.calendar_month_outlined
                                  : Icons.refresh_outlined,
                            ),
                            label: Text(
                              state.error == null ? 'Xem lịch khám' : 'Thử lại',
                            ),
                          ),
                        ),
                      ] else if (visible.isEmpty) ...[
                        Padding(
                          padding: const EdgeInsets.all(AppSpacing.xl),
                          child: Text(
                            _filter == _NotificationFilter.unread
                                ? 'Bạn đã đọc hết thông báo.'
                                : 'Chưa có thông báo nào ở mục này.',
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.bodyMedium
                                ?.copyWith(color: context.colors.muted),
                          ),
                        ),
                      ] else ...[
                        const SizedBox(height: AppSpacing.xs),
                        AppSwipeFade(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: _groupedItems(
                              context,
                              visible,
                              onTap: (item) {
                                controller.markRead(item.id);
                                final destination = item.safeDestination;
                                if (destination != null) {
                                  context.push(destination);
                                  return;
                                }
                                if (item.isAnnouncement) {
                                  _showAnnouncementDetails(context, item);
                                  return;
                                }
                                showAppToast(
                                  context,
                                  'Thông báo này chưa có nội dung chi tiết.',
                                );
                              },
                            ),
                          ),
                        ),
                      ],
                      if (state.hasNextPage) ...[
                        const SizedBox(height: AppSpacing.xs),
                        OutlinedButton.icon(
                          onPressed: state.isLoadingMore
                              ? null
                              : controller.loadMore,
                          icon: state.isLoadingMore
                              ? const SizedBox.square(
                                  dimension: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Icon(Icons.expand_more_outlined),
                          label: Text(
                            state.isLoadingMore
                                ? 'Đang tải thêm…'
                                : 'Xem thông báo cũ hơn',
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
        ),
      ),
    );
    if (widget.embeddedInMainNavigation) return content;
    return AppRouteBackScope(fallbackLocation: '/home', child: content);
  }
}

Future<void> _showAnnouncementDetails(
  BuildContext context,
  PatientNotification item,
) => showModalBottomSheet<void>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  showDragHandle: true,
  builder: (context) => SafeArea(
    child: Padding(
      padding: EdgeInsets.fromLTRB(
        24,
        4,
        24,
        24 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: item.type.background(context.colors),
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Icon(
                  item.type.icon,
                  color: item.type.foreground(context.colors),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              const Expanded(
                child: Text(
                  'Thông báo chung',
                  style: TextStyle(fontWeight: AppFontWeight.strong),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          Text(
            item.title,
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: AppFontWeight.strong),
          ),
          const SizedBox(height: AppSpacing.sm),
          ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * .45,
            ),
            child: SingleChildScrollView(
              child: Text(item.body, style: const TextStyle(height: 1.55)),
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Đã hiểu'),
            ),
          ),
        ],
      ),
    ),
  ),
);

List<Widget> _groupedItems(
  BuildContext context,
  List<PatientNotification> items, {
  required ValueChanged<PatientNotification> onTap,
}) {
  final today = vietnamToday();
  final todayItems = items
      .where((item) => !vietnamDateOf(item.publishedAt).isBefore(today))
      .toList(growable: false);
  final earlierItems = items
      .where((item) => vietnamDateOf(item.publishedAt).isBefore(today))
      .toList(growable: false);
  final widgets = <Widget>[];

  void addGroup(String title, List<PatientNotification> group) {
    if (group.isEmpty) return;
    widgets.add(
      Padding(
        padding: const EdgeInsets.only(
          top: AppSpacing.sm,
          bottom: AppSpacing.xxs,
        ),
        child: Text(
          title,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
            color: context.colors.muted,
            fontWeight: AppFontWeight.strong,
          ),
        ),
      ),
    );
    widgets.add(
      ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Column(
          children: [
            for (var i = 0; i < group.length; i += 1) ...[
              if (i > 0) Divider(height: 0.5, thickness: 0.5, indent: 60),
              NotificationCard(item: group[i], onTap: () => onTap(group[i])),
            ],
          ],
        ),
      ),
    );
  }

  addGroup('Hôm nay', todayItems);
  addGroup('Trước đó', earlierItems);
  return widgets;
}
