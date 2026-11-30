import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';

/// Ca làm việc lặp lại theo tuần. Ca là lịch mẫu để sinh khung giờ, nên sửa hay ngừng đều gửi yêu cầu cho quản trị duyệt.
class DoctorShiftsPage extends ConsumerWidget {
  const DoctorShiftsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final shifts = ref.watch(doctorShiftsProvider);
    final canRequest =
        ref.watch(doctorAuthControllerProvider).user?.can('schedule.request') ??
        false;
    return RefreshIndicator(
      onRefresh: () => ref.refresh(doctorShiftsProvider.future),
      child: shifts.when(
        loading: () => const Padding(
          padding: EdgeInsets.all(AppSpacing.page),
          child: AppLoadingSkeleton(height: 180),
        ),
        error: (error, _) => ListView(
          children: [
            AppLoadFailure(
              inline: true,
              error: error,
              onRetry: () => ref.invalidate(doctorShiftsProvider),
            ),
          ],
        ),
        data: (items) {
          final sorted = [...items]
            ..sort((a, b) {
              final day = _order(a.dayOfWeek).compareTo(_order(b.dayOfWeek));
              return day != 0 ? day : a.startTime.compareTo(b.startTime);
            });
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.page,
              AppSpacing.xs,
              AppSpacing.page,
              AppSpacing.xl,
            ),
            children: [
              if (canRequest)
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton.icon(
                    key: const Key('doctor-add-shift'),
                    onPressed: () => context.push('/doctor/schedule/request'),
                    icon: const Icon(Icons.add_outlined),
                    label: const Text('Đề xuất thêm ca'),
                  ),
                ),
              const SizedBox(height: AppSpacing.sm),
              if (sorted.isEmpty)
                const AppEmptyState(
                  icon: Icons.calendar_month_outlined,
                  title: 'Chưa có ca làm việc',
                  message: 'Gửi đề xuất thêm ca để quản trị duyệt.',
                )
              else
                for (final shift in sorted)
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                    child: _ShiftCard(shift: shift, canRequest: canRequest),
                  ),
            ],
          );
        },
      ),
    );
  }

  /// Thứ 2 đứng đầu, Chủ nhật cuối.
  int _order(int dayOfWeek) => dayOfWeek == 0 ? 7 : dayOfWeek;
}

class _ShiftCard extends StatelessWidget {
  const _ShiftCard({required this.shift, required this.canRequest});

  final DoctorShift shift;
  final bool canRequest;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(weekdayLabel(shift.dayOfWeek), style: text.titleSmall),
                Text(
                  '${shift.startTime} - ${shift.endTime} · ${shift.slotDuration} phút/ca',
                  style: text.bodyMedium?.copyWith(color: colors.textSoft),
                ),
                if (shift.facilityName != null)
                  Text(
                    shift.facilityName!,
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
              ],
            ),
          ),
          if (!shift.isActive)
            const AppStatusBadge(label: 'Đã ngừng', tone: AppStatusTone.danger),
          if (canRequest && shift.isActive)
            PopupMenuButton<ScheduleChangeType>(
              tooltip: 'Đề xuất thay đổi ca',
              onSelected: (type) => context.push(
                '/doctor/schedule/request?shift=${shift.id}&type=${type.name}',
              ),
              itemBuilder: (_) => const [
                PopupMenuItem(
                  value: ScheduleChangeType.update,
                  child: Text('Đề xuất sửa ca'),
                ),
                PopupMenuItem(
                  value: ScheduleChangeType.deactivate,
                  child: Text('Đề xuất ngừng ca'),
                ),
              ],
            ),
        ],
      ),
    );
  }
}
