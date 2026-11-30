import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_reason_dialog.dart';

/// Số ngày hiện trên dải chọn ngày (khớp cửa sổ đặt lịch của người khám).
const _daysShown = 14;

/// Khung giờ của một ngày: chọn ngày ở dải trên, mỗi khung giờ là một dòng. Khung trống khóa được (kèm lý do),
/// khung bị khóa mở được, khung đã có lịch thì mở thẳng chi tiết lịch hẹn.
class DoctorSlotsPage extends ConsumerStatefulWidget {
  const DoctorSlotsPage({super.key});

  @override
  ConsumerState<DoctorSlotsPage> createState() => _DoctorSlotsPageState();
}

class _DoctorSlotsPageState extends ConsumerState<DoctorSlotsPage> {
  late final List<DateTime> _days;
  late DateTime _selected;
  String? _busySlotId;

  @override
  void initState() {
    super.initState();
    final today = vietnamToday();
    _days = [for (var i = 0; i < _daysShown; i++) today.add(Duration(days: i))];
    _selected = today;
  }

  String get _date => formatApiDate(_selected);

  Future<void> _toggle(DoctorSlot slot) async {
    final actions = ref.read(doctorScheduleActionsProvider);
    String? reason;
    if (slot.isAvailable) {
      reason = await showReasonDialog(
        context,
        title: 'Khóa khung giờ ${slot.startTime}',
        label: 'Lý do khóa',
        confirmLabel: 'Khóa',
      );
      if (reason == null) return;
    }
    setState(() => _busySlotId = slot.id);
    try {
      if (slot.isAvailable) {
        await actions.lock(_date, slot.id, reason!);
      } else {
        await actions.unlock(_date, slot.id);
      }
      if (mounted) {
        showAppToast(
          context,
          slot.isAvailable ? 'Đã khóa khung giờ.' : 'Đã mở khóa khung giờ.',
          tone: AppStatusTone.success,
        );
      }
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    } finally {
      if (mounted) setState(() => _busySlotId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final slots = ref.watch(doctorSlotsProvider(_date));
    final canLock =
        ref.watch(doctorAuthControllerProvider).user?.can('schedule.lock') ??
        false;
    return Column(
      children: [
        SizedBox(
          height: 52,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.page),
            scrollDirection: Axis.horizontal,
            itemCount: _days.length,
            separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.xs),
            itemBuilder: (context, index) {
              final day = _days[index];
              return AppFilterChip(
                label: index == 0
                    ? 'Hôm nay'
                    : '${weekdayLabel(day.weekday % 7).replaceFirst('Chủ nhật', 'CN')} ${day.day}/${day.month}',
                selected: day == _selected,
                onTap: () => setState(() => _selected = day),
              );
            },
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => ref.refresh(doctorSlotsProvider(_date).future),
            child: slots.when(
              loading: () => const Padding(
                padding: EdgeInsets.all(AppSpacing.page),
                child: AppLoadingSkeleton(height: 180),
              ),
              error: (error, _) => ListView(
                children: [
                  AppLoadFailure(
                    inline: true,
                    error: error,
                    onRetry: () => ref.invalidate(doctorSlotsProvider(_date)),
                  ),
                ],
              ),
              data: (items) => items.isEmpty
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: const [
                        AppEmptyState(
                          icon: Icons.event_busy_outlined,
                          title: 'Không có khung giờ',
                          message:
                              'Ngày này không nằm trong ca làm việc của bạn.',
                        ),
                      ],
                    )
                  : ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.page,
                        AppSpacing.xs,
                        AppSpacing.page,
                        AppSpacing.xl,
                      ),
                      itemCount: items.length,
                      itemBuilder: (context, index) => _SlotRow(
                        slot: items[index],
                        canLock: canLock,
                        busy: _busySlotId == items[index].id,
                        onToggle: () => unawaited(_toggle(items[index])),
                      ),
                    ),
            ),
          ),
        ),
      ],
    );
  }
}

class _SlotRow extends StatelessWidget {
  const _SlotRow({
    required this.slot,
    required this.canLock,
    required this.busy,
    required this.onToggle,
  });

  final DoctorSlot slot;
  final bool canLock;
  final bool busy;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final (label, tone) = switch (slot) {
      DoctorSlot(isBooked: true) => ('Đã có lịch', AppStatusTone.info),
      DoctorSlot(isLocked: true) => ('Đã khóa', AppStatusTone.warning),
      DoctorSlot(isAvailable: true) => ('Trống', AppStatusTone.success),
      _ => ('Đã đóng', AppStatusTone.danger),
    };
    final action = canLock && (slot.isAvailable || slot.isLocked);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: AppSurfaceCard(
        onTap: slot.isBooked && slot.appointmentId != null
            ? () => context.push('/doctor/appointments/${slot.appointmentId}')
            : null,
        child: Row(
          children: [
            SizedBox(
              // Cột giờ rộng theo cỡ chữ để "08:00 - 08:30" luôn nằm một dòng và nhãn trạng thái thẳng hàng.
              width: MediaQuery.textScalerOf(context).scale(112),
              child: Text(
                '${slot.startTime} - ${slot.endTime}',
                maxLines: 1,
                softWrap: false,
                style: text.titleSmall,
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AppStatusBadge(label: label, tone: tone),
                  if (slot.isLocked && slot.lockReason != null)
                    Text(
                      slot.lockReason!,
                      style: text.bodySmall?.copyWith(color: colors.muted),
                    ),
                  if (slot.isBooked && slot.bookingCode != null)
                    Text(
                      'Mã ${slot.bookingCode}',
                      style: text.bodySmall?.copyWith(color: colors.muted),
                    ),
                ],
              ),
            ),
            if (busy)
              const SizedBox.square(
                dimension: 24,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            else if (action)
              TextButton(
                onPressed: onToggle,
                child: Text(slot.isAvailable ? 'Khóa' : 'Mở khóa'),
              ),
          ],
        ),
      ),
    );
  }
}
