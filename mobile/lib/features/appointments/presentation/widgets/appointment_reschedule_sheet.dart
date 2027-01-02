import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_calendar_dialog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_slot_picker.dart';

/// Người khám tự đổi giờ với cùng bác sĩ: chọn giờ mới, đối chiếu giờ cũ và mới, rồi kết quả.
/// Trả về mã lịch mới (id) khi người dùng chọn xem lịch mới, null khi đóng.
Future<String?> showRescheduleSheet(
  BuildContext context,
  PatientAppointment appointment,
) => showAppSheet<String>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  useRootNavigator: true,
  // Đóng bằng nút hoặc Back để không lỡ tay vuốt mất khi đang gửi.
  enableDrag: false,
  isDismissible: false,
  showClose: false,
  builder: (_) => AppointmentRescheduleSheet(appointment: appointment),
);

enum _Step { pick, confirm, done }

class AppointmentRescheduleSheet extends ConsumerStatefulWidget {
  const AppointmentRescheduleSheet({required this.appointment, super.key});

  final PatientAppointment appointment;

  @override
  ConsumerState<AppointmentRescheduleSheet> createState() =>
      _RescheduleSheetState();
}

class _RescheduleSheetState extends ConsumerState<AppointmentRescheduleSheet> {
  final _reason = TextEditingController();
  _Step _step = _Step.pick;
  String? _date;
  BookingSlot? _slot;
  PatientAppointment? _created;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final date = await showBookingCalendar(
      context,
      doctorId: widget.appointment.doctorId!,
      selectedDate: _date,
    );
    if (date == null || !mounted) return;
    setState(() {
      _date = date;
      _slot = null;
      _error = null;
    });
  }

  Future<void> _submit() async {
    final slot = _slot;
    if (slot == null || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final created = await ref
          .read(appointmentsControllerProvider.notifier)
          .reschedule(
            id: widget.appointment.id,
            timeSlotId: slot.id,
            reason: _reason.text,
          );
      if (!mounted) return;
      setState(() {
        _created = created;
        _step = _Step.done;
        _busy = false;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      // Giờ vừa bị người khác đặt: tải lại danh sách để chọn giờ khác.
      ref.invalidate(rescheduleSlotsProvider);
      setState(() {
        _error = error.message;
        _busy = false;
      });
    }
  }

  void _back() {
    if (_busy) return;
    if (_step == _Step.confirm) {
      setState(() {
        _step = _Step.pick;
        _error = null;
      });
      return;
    }
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return PopScope(
      canPop: !_busy && _step != _Step.confirm,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.page,
          AppSpacing.sm,
          AppSpacing.page,
          AppSpacing.page + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(switch (_step) {
                      _Step.pick => 'Đổi lịch',
                      _Step.confirm => 'Kiểm tra giờ mới',
                      _Step.done => 'Đã đổi lịch',
                    }, style: text.titleLarge),
                  ),
                  IconButton(
                    tooltip: 'Đóng',
                    onPressed: _busy ? null : () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_outlined),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              ...switch (_step) {
                _Step.pick => _pickStep(context),
                _Step.confirm => _confirmStep(context),
                _Step.done => _doneStep(context),
              },
            ],
          ),
        ),
      ),
    );
  }

  Widget _errorText(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Text(
      _error!,
      key: const Key('reschedule-error'),
      style: Theme.of(
        context,
      ).textTheme.bodyMedium?.copyWith(color: context.colors.danger),
    ),
  );

  String _when(String time, String date) =>
      '${formatTimeShort(time)}, ${formatDateVi(date)}';

  List<Widget> _pickStep(BuildContext context) {
    final appointment = widget.appointment;
    final text = Theme.of(context).textTheme;
    final muted = text.bodyMedium?.copyWith(color: context.colors.muted);
    final date = _date;
    return [
      Text(
        'Đang đặt: ${_when(appointment.startTime, appointment.appointmentDate)} · ${appointment.doctorName}',
        style: muted,
      ),
      const SizedBox(height: AppSpacing.sm),
      OutlinedButton.icon(
        key: const Key('reschedule-date'),
        onPressed: () => unawaited(_pickDate()),
        icon: const Icon(Icons.calendar_month_outlined),
        label: Text(
          date == null ? 'Chọn ngày mới' : 'Ngày ${formatDateVi(date)}',
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
      if (date != null)
        Consumer(
          builder: (context, ref, _) {
            final key = (doctorId: appointment.doctorId!, date: date);
            return ref
                .watch(rescheduleSlotsProvider(key))
                .when(
                  loading: () => const AppLoadingSkeleton(height: 120),
                  error: (_, _) => TextButton.icon(
                    onPressed: () =>
                        ref.invalidate(rescheduleSlotsProvider(key)),
                    icon: const Icon(Icons.refresh_outlined),
                    label: const Text('Không tải được giờ trống. Thử lại'),
                  ),
                  data: (slots) => slots.isEmpty
                      ? Text('Ngày này không còn giờ trống.', style: muted)
                      : BookingSlotPicker(
                          items: slots,
                          selectedId: _slot?.id,
                          onSelected: (id) => setState(
                            () => _slot = slots.firstWhere(
                              (item) => item.id == id,
                            ),
                          ),
                        ),
                );
          },
        ),
      if (_slot case final slot?) ...[
        const SizedBox(height: AppSpacing.sm),
        Text(
          '${formatTimeRange(slot.startTime, slot.endTime)}. ${slot.seatLine}.',
          style: muted,
        ),
      ],
      const SizedBox(height: AppSpacing.sm),
      TextField(
        controller: _reason,
        maxLength: 500,
        minLines: 1,
        maxLines: 3,
        decoration: const InputDecoration(
          labelText: 'Lý do đổi (không bắt buộc)',
        ),
      ),
      if (_error != null) _errorText(context),
      AppPrimaryButton(
        key: const Key('reschedule-continue'),
        label: 'Tiếp tục',
        onPressed: _slot == null
            ? null
            : () => setState(() {
                _step = _Step.confirm;
                _error = null;
              }),
      ),
    ];
  }

  List<Widget> _confirmStep(BuildContext context) {
    final appointment = widget.appointment;
    final slot = _slot!;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final muted = text.bodySmall?.copyWith(color: colors.muted);
    final facility = slot.facilityName;
    return [
      Text('Giờ cũ', style: muted),
      Text(
        _when(appointment.startTime, appointment.appointmentDate),
        style: text.bodyLarge?.copyWith(decoration: TextDecoration.lineThrough),
      ),
      const SizedBox(height: AppSpacing.sm),
      Text('Giờ mới', style: muted),
      Text(_when(slot.startTime, slot.date), style: text.titleMedium),
      if (facility != null && facility != appointment.facilityName) ...[
        const SizedBox(height: AppSpacing.sm),
        Text(
          'Giờ mới khám tại $facility${slot.facilityAddress == null ? '' : ', ${slot.facilityAddress}'}.',
          style: text.bodyMedium?.copyWith(color: colors.warning),
        ),
      ],
      const SizedBox(height: AppSpacing.sm),
      Text('Phí giữ nguyên. Lịch mới có mã mới.', style: muted),
      const SizedBox(height: AppSpacing.md),
      if (_error != null) _errorText(context),
      AppPrimaryButton(
        key: const Key('reschedule-submit'),
        label: 'Đổi lịch',
        loading: _busy,
        onPressed: _busy ? null : () => unawaited(_submit()),
      ),
      TextButton(
        onPressed: _busy ? null : _back,
        child: const Text('Chọn giờ khác'),
      ),
    ];
  }

  List<Widget> _doneStep(BuildContext context) {
    final created = _created!;
    final text = Theme.of(context).textTheme;
    return [
      Text('Mã lịch mới ${created.bookingCode}', style: text.titleMedium),
      Text(
        '${_when(created.startTime, created.appointmentDate)} · ${created.doctorName}',
        style: text.bodyMedium,
      ),
      const SizedBox(height: AppSpacing.xs),
      Text(
        'Email về giờ mới sẽ gửi tới bạn.',
        style: text.bodySmall?.copyWith(color: context.colors.muted),
      ),
      const SizedBox(height: AppSpacing.md),
      AppPrimaryButton(
        key: const Key('reschedule-open-new'),
        label: 'Xem lịch mới',
        onPressed: () => Navigator.of(context).pop(created.id),
      ),
    ];
  }
}
