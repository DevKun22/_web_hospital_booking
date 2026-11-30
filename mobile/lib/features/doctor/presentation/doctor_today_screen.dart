import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';

/// Tab Hôm nay: lời chào, các con số cần xử lý và danh sách lịch khám trong ngày.
class DoctorTodayScreen extends ConsumerWidget {
  const DoctorTodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(doctorAuthControllerProvider).user;
    final workspace = ref.watch(doctorWorkspaceProvider);
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Hôm nay')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => ref.refresh(doctorWorkspaceProvider.future),
          child: workspace.when(
            loading: () => const _Loading(),
            error: (error, _) => ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                AppLoadFailure(
                  inline: true,
                  error: error,
                  onRetry: () => ref.invalidate(doctorWorkspaceProvider),
                ),
              ],
            ),
            data: (data) => ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                AppSpacing.xs,
                AppSpacing.page,
                AppSpacing.xl,
              ),
              children: [
                Text(
                  'Xin chào, ${user?.fullName ?? 'bác sĩ'}',
                  style: text.titleLarge,
                ),
                const SizedBox(height: AppSpacing.md),
                _Summary(data: data),
                const SizedBox(height: AppSpacing.lg),
                Text(
                  'Lịch khám hôm nay (${data.today.length})',
                  style: text.titleMedium,
                ),
                const SizedBox(height: AppSpacing.sm),
                if (data.today.isEmpty)
                  const AppEmptyState(
                    icon: Icons.event_available_outlined,
                    title: 'Hôm nay chưa có lịch khám',
                    message: 'Lịch mới sẽ xuất hiện ở đây khi người khám đặt.',
                  )
                else
                  for (final item in data.today)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                      child: _AppointmentCard(item: item),
                    ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) => const SingleChildScrollView(
    padding: EdgeInsets.all(AppSpacing.page),
    child: Column(
      children: [
        AppLoadingSkeleton(height: 96),
        SizedBox(height: AppSpacing.md),
        AppLoadingSkeleton(height: 84),
        SizedBox(height: AppSpacing.sm),
        AppLoadingSkeleton(height: 84),
      ],
    ),
  );
}

class _Summary extends StatelessWidget {
  const _Summary({required this.data});

  final DoctorWorkspace data;

  @override
  Widget build(BuildContext context) {
    final items = <(String, String)>[
      ('${data.remainingToday}', 'Còn phải khám'),
      ('${data.inProgressCount}', 'Đang khám'),
      ('${data.draftRecordCount}', 'Bệnh án nháp'),
      ('${data.slotBooked}/${data.slotTotal}', 'Khung giờ đã đặt'),
    ];
    return Wrap(
      spacing: AppSpacing.xs,
      runSpacing: AppSpacing.xs,
      children: [
        for (final (value, label) in items)
          SizedBox(
            width:
                (MediaQuery.sizeOf(context).width -
                    AppSpacing.page * 2 -
                    AppSpacing.xs) /
                2,
            child: AppSurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    value,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      color: context.colors.primary,
                    ),
                  ),
                  Text(
                    label,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: context.colors.muted,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.item});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context) => AppRecordCard(
    title: item.patientName,
    code: item.bookingCode,
    badge: AppStatusBadge(
      label: item.statusLabel,
      tone: switch (item.statusTone) {
        DoctorStatusTone.success => AppStatusTone.success,
        DoctorStatusTone.info => AppStatusTone.info,
        DoctorStatusTone.warning => AppStatusTone.warning,
        DoctorStatusTone.danger => AppStatusTone.danger,
      },
    ),
    subtitles: [if (item.reason != null) item.reason!],
    meta: [
      AppRecordMeta(
        Icons.schedule_outlined,
        '${item.startTime} - ${item.endTime}',
      ),
      if (item.facilityName != null)
        AppRecordMeta(Icons.location_on_outlined, item.facilityName!),
    ],
  );
}
