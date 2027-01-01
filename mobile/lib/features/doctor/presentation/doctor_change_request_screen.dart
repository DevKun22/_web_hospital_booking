import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';

/// Biểu mẫu đề xuất đổi lịch làm việc: thêm ca mới, sửa hoặc ngừng một ca có sẵn. Yêu cầu gửi quản trị duyệt,
/// ngày áp dụng không ở quá khứ. [shiftId] và [initialType] điền sẵn khi mở từ một ca.
class DoctorChangeRequestScreen extends ConsumerStatefulWidget {
  const DoctorChangeRequestScreen({super.key, this.shiftId, this.initialType});

  final String? shiftId;
  final ScheduleChangeType? initialType;

  @override
  ConsumerState<DoctorChangeRequestScreen> createState() =>
      _DoctorChangeRequestScreenState();
}

class _DoctorChangeRequestScreenState
    extends ConsumerState<DoctorChangeRequestScreen> {
  static const _durations = [15, 20, 30, 45, 60, 90, 120];

  late ScheduleChangeType _type;
  String? _shiftId;
  int _dayOfWeek = 1;
  TimeOfDay _start = const TimeOfDay(hour: 8, minute: 0);
  TimeOfDay _end = const TimeOfDay(hour: 11, minute: 30);
  int _duration = 30;
  int _capacity = 1;
  late DateTime _effectiveFrom;
  final _reason = TextEditingController();
  bool _submitting = false;
  ApiException? _error;
  bool _prefilled = false;

  @override
  void initState() {
    super.initState();
    _type = widget.initialType ?? ScheduleChangeType.create;
    _shiftId = widget.shiftId;
    _effectiveFrom = vietnamToday().add(const Duration(days: 1));
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  String _time(TimeOfDay value) =>
      '${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';

  TimeOfDay _parse(String value) {
    final parts = value.split(':');
    return TimeOfDay(
      hour: int.tryParse(parts.first) ?? 8,
      minute: int.tryParse(parts.last) ?? 0,
    );
  }

  void _useShift(DoctorShift shift) {
    setState(() {
      _shiftId = shift.id;
      _dayOfWeek = shift.dayOfWeek;
      _start = _parse(shift.startTime);
      _end = _parse(shift.endTime);
      _duration = shift.slotDuration;
      _capacity = shift.slotCapacity;
    });
  }

  bool get _needsShift => _type != ScheduleChangeType.create;

  String? get _problem {
    if (_needsShift && _shiftId == null) return 'Chọn ca cần thay đổi.';
    if (_end.hour * 60 + _end.minute <= _start.hour * 60 + _start.minute) {
      return 'Giờ kết thúc phải sau giờ bắt đầu.';
    }
    if (_duration ~/ _capacity < 5) {
      return 'Mỗi người cần ít nhất 5 phút: giảm số người hoặc kéo dài khung giờ.';
    }
    if (_reason.text.trim().length < 5) return 'Lý do tối thiểu 5 ký tự.';
    return null;
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref
          .read(doctorScheduleActionsProvider)
          .submitChange(
            ScheduleChangeInput(
              type: _type,
              scheduleId: _needsShift ? _shiftId : null,
              dayOfWeek: _dayOfWeek,
              startTime: _time(_start),
              endTime: _time(_end),
              slotDuration: _duration,
              slotCapacity: _capacity,
              effectiveFrom: formatApiDate(_effectiveFrom),
              reason: _reason.text.trim(),
            ),
          );
      if (!mounted) return;
      showAppToast(
        context,
        'Đã gửi yêu cầu, chờ quản trị duyệt.',
        tone: AppStatusTone.success,
      );
      AppDetailHero.popOrGo(context, '/doctor/schedule');
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _pickTime(bool start) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: start ? _start : _end,
    );
    if (picked != null) setState(() => start ? _start = picked : _end = picked);
  }

  Future<void> _pickDate() async {
    final today = vietnamToday();
    final picked = await showDatePicker(
      context: context,
      initialDate: _effectiveFrom,
      firstDate: today,
      lastDate: today.add(const Duration(days: 365)),
    );
    if (picked != null) {
      setState(
        () => _effectiveFrom = DateTime.utc(
          picked.year,
          picked.month,
          picked.day,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final shifts = ref.watch(doctorShiftsProvider).value ?? const [];
    // Mở từ một ca cụ thể: điền sẵn giờ của ca đó đúng một lần khi dữ liệu ca đã về.
    final preset = shifts.where((s) => s.id == widget.shiftId).firstOrNull;
    if (!_prefilled && preset != null) {
      _prefilled = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _useShift(preset);
      });
    }
    final text = Theme.of(context).textTheme;
    final problem = _problem;
    return AppRouteBackScope(
      fallbackLocation: '/doctor/schedule',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(
            fallbackLocation: '/doctor/schedule',
          ),
          title: const Text('Đề xuất đổi lịch'),
        ),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.page),
            children: [
              if (_error != null) ...[
                AppErrorBanner(error: _error!),
                const SizedBox(height: AppSpacing.md),
              ],
              SegmentedButton<ScheduleChangeType>(
                segments: [
                  for (final type in ScheduleChangeType.values)
                    ButtonSegment(value: type, label: Text(type.label)),
                ],
                selected: {_type},
                onSelectionChanged: (value) =>
                    setState(() => _type = value.first),
              ),
              const SizedBox(height: AppSpacing.md),
              if (_needsShift)
                DropdownButtonFormField<String>(
                  key: const Key('change-shift'),
                  initialValue: _shiftId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'Ca cần thay đổi',
                  ),
                  items: [
                    for (final shift in shifts.where((s) => s.isActive))
                      DropdownMenuItem(
                        value: shift.id,
                        child: Text(shift.label),
                      ),
                  ],
                  onChanged: (id) {
                    final shift = shifts.where((s) => s.id == id).firstOrNull;
                    if (shift != null) _useShift(shift);
                  },
                ),
              if (_type != ScheduleChangeType.deactivate) ...[
                if (_needsShift) const SizedBox(height: AppSpacing.sm),
                DropdownButtonFormField<int>(
                  key: const Key('change-day'),
                  initialValue: _dayOfWeek,
                  decoration: const InputDecoration(
                    labelText: 'Ngày trong tuần',
                  ),
                  items: [
                    for (final day in const [1, 2, 3, 4, 5, 6, 0])
                      DropdownMenuItem(
                        value: day,
                        child: Text(weekdayLabel(day)),
                      ),
                  ],
                  onChanged: (value) => setState(() => _dayOfWeek = value ?? 1),
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        key: const Key('change-start'),
                        onPressed: () => unawaited(_pickTime(true)),
                        child: Text('Từ ${_time(_start)}'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: OutlinedButton(
                        key: const Key('change-end'),
                        onPressed: () => unawaited(_pickTime(false)),
                        child: Text('Đến ${_time(_end)}'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                DropdownButtonFormField<int>(
                  key: ValueKey('change-duration-$_shiftId'),
                  initialValue: _duration,
                  decoration: const InputDecoration(
                    labelText: 'Độ dài mỗi khung giờ',
                  ),
                  items: [
                    for (final value in {
                      ..._durations,
                      _duration,
                    }.toList()..sort())
                      DropdownMenuItem(
                        value: value,
                        child: Text('$value phút'),
                      ),
                  ],
                  onChanged: (value) => setState(() => _duration = value ?? 30),
                ),
                const SizedBox(height: AppSpacing.sm),
                DropdownButtonFormField<int>(
                  key: ValueKey('change-capacity-$_shiftId'),
                  initialValue: _capacity,
                  decoration: InputDecoration(
                    labelText: 'Số người mỗi khung',
                    helperText: _capacity > 1
                        ? 'Khoảng ${_duration ~/ _capacity} phút một người.'
                        : null,
                  ),
                  items: [
                    for (var value = 1; value <= 20; value += 1)
                      DropdownMenuItem(
                        value: value,
                        child: Text('$value người'),
                      ),
                  ],
                  onChanged: (value) => setState(() => _capacity = value ?? 1),
                ),
              ],
              const SizedBox(height: AppSpacing.sm),
              OutlinedButton.icon(
                onPressed: () => unawaited(_pickDate()),
                icon: const Icon(Icons.event_outlined),
                label: Text(
                  'Áp dụng từ ${formatDateVi(formatApiDate(_effectiveFrom))}',
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                key: const Key('change-reason'),
                controller: _reason,
                maxLength: FieldLimit.reason,
                buildCounter: nearLimitCounter,
                maxLines: 3,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  labelText: 'Lý do đề xuất',
                  helperText: 'Quản trị đọc lý do này khi duyệt.',
                ),
              ),
              if (problem != null && _reason.text.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.xs),
                  child: Text(
                    problem,
                    style: text.bodySmall?.copyWith(
                      color: context.colors.danger,
                    ),
                  ),
                ),
              const SizedBox(height: AppSpacing.lg),
              AppPrimaryButton(
                label: 'Gửi đề xuất',
                loading: _submitting,
                onPressed: problem != null || _submitting
                    ? null
                    : () => unawaited(_submit()),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
