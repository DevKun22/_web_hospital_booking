import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';

/// Tab Lịch hẹn: ba cách xem (Cần xử lý, Hôm nay, Đã khám) và ô tìm theo tên, số điện thoại hoặc mã lịch.
/// Danh sách tải theo trang và chỉ dựng các thẻ đang gần vùng nhìn.
class DoctorAppointmentsScreen extends ConsumerStatefulWidget {
  const DoctorAppointmentsScreen({super.key});

  @override
  ConsumerState<DoctorAppointmentsScreen> createState() =>
      _DoctorAppointmentsScreenState();
}

class _DoctorAppointmentsScreenState
    extends ConsumerState<DoctorAppointmentsScreen> {
  static const _views = <(DoctorAppointmentView, String)>[
    (DoctorAppointmentView.active, 'Cần xử lý'),
    (DoctorAppointmentView.today, 'Hôm nay'),
    (DoctorAppointmentView.done, 'Đã khám'),
  ];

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
    return Scaffold(
      appBar: AppBar(
        title: const Text('Lịch hẹn'),
        actions: const [DoctorBellAction()],
      ),
      body: SafeArea(
        child: AppCatalogScaffold(
          embedded: true,
          title: 'Lịch hẹn',
          onRefresh: () => controller.load(),
          onLoadMore: controller.loadMore,
          pageStorageKey: const PageStorageKey('doctor-appointments-list'),
          itemCount: state.items.length,
          itemBuilder: (context, index) {
            final item = state.items[index];
            final previous = index == 0 ? null : state.items[index - 1];
            final day = item.date;
            final startsDay =
                day != null &&
                (previous?.date == null ||
                    formatApiDate(previous!.date!) != formatApiDate(day));
            return Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (startsDay)
                    Padding(
                      padding: const EdgeInsets.only(
                        top: AppSpacing.xs,
                        bottom: AppSpacing.xs,
                      ),
                      child: Text(
                        formatDayHeading(day),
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
                for (final (view, label) in _views)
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
            if (state.total > 0)
              Padding(
                padding: const EdgeInsets.only(
                  top: AppSpacing.md,
                  bottom: AppSpacing.sm,
                ),
                child: Text(
                  '${state.total} lịch hẹn',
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
              const AppEmptyState(
                icon: Icons.event_available_outlined,
                title: 'Không có lịch hẹn',
                message: 'Thử đổi cách xem hoặc từ khóa tìm kiếm.',
              ),
          ],
        ),
      ),
    );
  }
}
