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
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';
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
  bool _showPast = false;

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
        await actions.lock(_date, [slot.id], reason!);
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

  Future<void> _lockSession(String session, List<DoctorSlot> open) async {
    final reason = await showReasonDialog(
      context,
      title: 'Khóa ${session.toLowerCase()}',
      label: 'Lý do khóa',
      helper:
          'Khóa ${open.length} khung giờ còn trống. Lịch đã đặt giữ nguyên.',
      confirmLabel: 'Khóa buổi',
    );
    if (reason == null || !mounted) return;
    setState(() => _busySlotId = session);
    await runDoctorAction(
      context,
      () => ref.read(doctorScheduleActionsProvider).lock(_date, [
        for (final slot in open) slot.id,
      ], reason),
      'Đã khóa ${open.length} khung giờ.',
    );
    if (mounted) setState(() => _busySlotId = null);
  }

  /// Khung đã qua gọn lại một dòng; phần còn lại chia theo buổi.
  List<Widget> _rows(List<DoctorSlot> items, bool canLock) {
    final past = [
      for (final slot in items)
        if (slot.isPast) slot,
    ];
    final sessions = <String, List<DoctorSlot>>{};
    for (final slot in items) {
      if (!slot.isPast) sessions.putIfAbsent(slot.session, () => []).add(slot);
    }
    _SlotRow row(DoctorSlot slot) => _SlotRow(
      slot: slot,
      canLock: canLock && _busySlotId == null,
      busy: _busySlotId == slot.id,
      onToggle: () => unawaited(_toggle(slot)),
    );
    return [
      if (past.isNotEmpty)
        TextButton.icon(
          key: const Key('doctor-past-slots'),
          onPressed: () => setState(() => _showPast = !_showPast),
          icon: Icon(
            _showPast ? Icons.expand_less_outlined : Icons.expand_more_outlined,
          ),
          label: Text('${past.length} khung giờ đã qua'),
        ),
      if (_showPast)
        for (final slot in past) row(slot),
      for (final MapEntry(key: session, value: slots) in sessions.entries) ...[
        _SessionHeader(
          title: session,
          busy: _busySlotId == session,
          onLock:
              canLock &&
                  _busySlotId == null &&
                  slots.any((slot) => slot.isAvailable)
              ? () => unawaited(
                  _lockSession(session, [
                    for (final slot in slots)
                      if (slot.isAvailable) slot,
                  ]),
                )
              : null,
        ),
        for (final slot in slots) row(slot),
      ],
    ];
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
                onTap: () => setState(() {
                  _selected = day;
                  _showPast = false;
                }),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.page),
          child: Align(
            alignment: Alignment.centerLeft,
            child: Wrap(
              spacing: AppSpacing.xs,
              children: [
                if (canLock)
                  OutlinedButton.icon(
                    key: const Key('doctor-time-off'),
                    onPressed: () => context.push('/doctor/schedule/time-off'),
                    icon: const Icon(Icons.event_busy_outlined),
                    label: const Text('Báo nghỉ'),
                  ),
                OutlinedButton(
                  key: const Key('doctor-shifts'),
                  onPressed: () => context.push('/doctor/schedule/shifts'),
                  child: const Text('Ca cố định và yêu cầu đổi'),
                ),
              ],
            ),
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
                  : ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.page,
                        AppSpacing.xs,
                        AppSpacing.page,
                        AppSpacing.xl,
                      ),
                      children: _rows(items, canLock),
                    ),
            ),
          ),
        ),
      ],
    );
  }
}

class _SessionHeader extends StatelessWidget {
  const _SessionHeader({
    required this.title,
    required this.busy,
    required this.onLock,
  });

  final String title;
  final bool busy;

  /// Null khi không còn khung trống hoặc vai không được khóa.
  final VoidCallback? onLock;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
    child: Row(
      children: [
        Expanded(
          child: Text(title, style: Theme.of(context).textTheme.titleSmall),
        ),
        if (busy)
          const SizedBox.square(
            dimension: 24,
            child: CircularProgressIndicator(strokeWidth: 2),
          )
        else if (onLock != null)
          TextButton(onPressed: onLock, child: const Text('Khóa buổi')),
      ],
    ),
  );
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
      DoctorSlot(isBooked: true) => (
        slot.isShared ? 'Đủ ${slot.capacity} người' : 'Đã có lịch',
        AppStatusTone.info,
      ),
      DoctorSlot(isLocked: true) => ('Đã khóa', AppStatusTone.warning),
      DoctorSlot(isAvailable: true) => (
        slot.isShared
            ? 'Còn ${slot.capacity - slot.visits.length}/${slot.capacity} chỗ'
            : 'Trống',
        AppStatusTone.success,
      ),
      _ => ('Đã đóng', AppStatusTone.danger),
    };
    final onlyVisit = slot.isShared ? null : slot.visits.firstOrNull;
    final opensVisit = onlyVisit != null;
    final action =
        canLock && !slot.isPast && (slot.isAvailable || slot.isLocked);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: AppSurfaceCard(
        onTap: opensVisit
            ? () => context.push('/doctor/appointments/${onlyVisit.id}')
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
                  if (onlyVisit != null)
                    Text(onlyVisit.patientName, style: text.bodyMedium)
                  else
                    for (final visit in slot.visits)
                      InkWell(
                        onTap: () =>
                            context.push('/doctor/appointments/${visit.id}'),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: AppSpacing.sm,
                          ),
                          child: Text(
                            'Số ${visit.queueNumber ?? '-'} · ${visit.startTime} · ${visit.patientName}',
                            style: text.bodyMedium?.copyWith(
                              color: colors.primary,
                            ),
                          ),
                        ),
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
              )
            else if (opensVisit)
              Text(
                'Xem ca',
                style: text.labelLarge?.copyWith(color: colors.primary),
              ),
          ],
        ),
      ),
    );
  }
}
