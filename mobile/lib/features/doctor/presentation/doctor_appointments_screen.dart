import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_next_visit.dart';

/// Tab Lịch khám, màn đầu của bác sĩ: người cần khám tiếp, lịch hôm nay, sắp tới, quá giờ và đã khám; tìm theo tên, số
/// điện thoại hoặc mã lịch.
/// Danh sách tải theo trang và chỉ dựng các thẻ đang gần vùng nhìn.
class DoctorAppointmentsScreen extends ConsumerStatefulWidget {
  const DoctorAppointmentsScreen({super.key});

  @override
  ConsumerState<DoctorAppointmentsScreen> createState() =>
      _DoctorAppointmentsScreenState();
}

class _DoctorAppointmentsScreenState
    extends ConsumerState<DoctorAppointmentsScreen> {
  final _search = TextEditingController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (mounted) {
        unawaited(
          ref.read(doctorAppointmentsControllerProvider.notifier).load(),
        );
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  String _count(String label, int? count) =>
      count == null || count == 0 ? label : '$label $count';

  void _onSearch(String value) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) {
        unawaited(
          ref
              .read(doctorAppointmentsControllerProvider.notifier)
              .load(query: value),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(doctorAppointmentsControllerProvider);
    final controller = ref.read(doctorAppointmentsControllerProvider.notifier);
    final workspace = ref.watch(doctorWorkspaceProvider).value;
    final isToday = state.filter == DoctorAppointmentView.today;
    // Người cần khám tiếp đứng riêng ở đầu, không lặp lại trong danh sách bên dưới.
    final next = isToday && state.query.isEmpty ? workspace?.next : null;
    final items = [
      for (final item in state.items)
        if (item.id != next?.id) item,
    ];
    final views = <(DoctorAppointmentView, String)>[
      (
        DoctorAppointmentView.today,
        _count('Hôm nay', workspace?.remainingToday),
      ),
      (DoctorAppointmentView.upcoming, 'Sắp tới'),
      (
        DoctorAppointmentView.overdue,
        _count('Quá giờ', workspace?.overdueCount),
      ),
      (DoctorAppointmentView.done, 'Đã khám'),
    ];
    final unfinished = workspace?.unfinishedCount ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Lịch khám'),
        actions: const [DoctorBellAction()],
      ),
      body: SafeArea(
        child: AppCatalogScaffold(
          embedded: true,
          title: 'Lịch khám',
          onRefresh: () {
            ref.invalidate(doctorWorkspaceProvider);
            return controller.load();
          },
          onLoadMore: controller.loadMore,
          pageStorageKey: const PageStorageKey('doctor-appointments-list'),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final item = items[index];
            final previous = index == 0 ? null : items[index - 1];
            final day = item.date;
            final startsDay =
                !isToday &&
                day != null &&
                (previous?.date == null ||
                    formatApiDate(previous!.date!) != formatApiDate(day));
            final startsInactive =
                isToday && item.isInactive && !(previous?.isInactive ?? false);
            final heading = startsDay
                ? formatDayHeading(day)
                : startsInactive
                ? 'Đã đổi hoặc hủy'
                : null;
            return Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (heading != null)
                    Padding(
                      padding: const EdgeInsets.only(
                        top: AppSpacing.xs,
                        bottom: AppSpacing.xs,
                      ),
                      child: Text(
                        heading,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: context.colors.textSoft,
                        ),
                      ),
                    ),
                  DoctorAppointmentCard(item: item),
                ],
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
            AppSearchField(
              key: const Key('doctor-appointments-search'),
              controller: _search,
              hintText: 'Tên, số điện thoại hoặc mã lịch',
              onChanged: _onSearch,
              onClear: () {
                _search.clear();
                setState(() {});
                unawaited(controller.load(query: ''));
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                for (final (view, label) in views)
                  AppFilterChip(
                    label: label,
                    selected: state.filter == view,
                    onTap: () => unawaited(controller.load(filter: view)),
                  ),
              ],
            ),
            if (state.error != null && state.items.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.md),
              AppErrorBanner(
                error: state.error!,
                onDismiss: controller.dismissError,
                onRetry: controller.load,
              ),
            ],
            if (state.isLoading && state.items.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              const LinearProgressIndicator(minHeight: 2),
            ],
            if (next != null) ...[
              const SizedBox(height: AppSpacing.md),
              DoctorNextVisit(item: next),
            ],
            if (isToday && unfinished > 0) ...[
              const SizedBox(height: AppSpacing.sm),
              AppSurfaceCard(
                key: const Key('doctor-drafts'),
                onTap: () {
                  unawaited(
                    ref
                        .read(doctorRecordsControllerProvider.notifier)
                        .load(filter: DoctorRecordView.unfinished),
                  );
                  context.go('/doctor/records');
                },
                child: Row(
                  children: [
                    Expanded(child: Text('$unfinished hồ sơ còn dở')),
                    const Icon(Icons.chevron_right_outlined),
                  ],
                ),
              ),
            ],
            if (state.total > 0)
              Padding(
                padding: const EdgeInsets.only(
                  top: AppSpacing.md,
                  bottom: AppSpacing.sm,
                ),
                child: Text(
                  '${state.total} lịch khám',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    color: context.colors.textSoft,
                  ),
                ),
              )
            else
              const SizedBox(height: AppSpacing.md),
            if (state.isLoading && state.items.isEmpty)
              ...List.generate(
                4,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppLoadingSkeleton(height: 110),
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
                icon: Icons.event_available_outlined,
                title: state.query.isNotEmpty
                    ? 'Không tìm thấy lịch khám'
                    : switch (state.filter) {
                        DoctorAppointmentView.today =>
                          'Hôm nay chưa có lịch khám',
                        DoctorAppointmentView.overdue =>
                          'Không có lịch quá giờ',
                        _ => 'Không có lịch khám',
                      },
                message: 'Thử đổi cách xem hoặc từ khóa tìm kiếm.',
              ),
          ],
        ),
      ),
    );
  }
}
