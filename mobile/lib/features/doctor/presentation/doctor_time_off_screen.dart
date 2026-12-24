import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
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

/// Báo nghỉ theo khoảng ngày: đóng mọi khung giờ còn trống. Lịch đã đặt giữ nguyên và được liệt kê để theo dõi, nhân viên
/// tiếp nhận được báo để liên hệ người khám.
class DoctorTimeOffScreen extends ConsumerStatefulWidget {
  const DoctorTimeOffScreen({super.key});

  @override
  ConsumerState<DoctorTimeOffScreen> createState() =>
      _DoctorTimeOffScreenState();
}

class _DoctorTimeOffScreenState extends ConsumerState<DoctorTimeOffScreen> {
  final _reason = TextEditingController();
  DateTime _from = vietnamToday();
  DateTime _to = vietnamToday();
  bool _busy = false;
  ApiException? _error;
  DoctorTimeOffResult? _result;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  String _label(DateTime day) => formatDateVi(formatApiDate(day));

  Future<void> _pick({required bool from}) async {
    final today = vietnamToday();
    final picked = await showDatePicker(
      context: context,
      initialDate: from ? _from : _to,
      firstDate: from ? today : _from,
      lastDate: today.add(const Duration(days: 90)),
    );
    if (picked == null || !mounted) return;
    final day = DateTime.utc(picked.year, picked.month, picked.day);
    setState(() {
      if (from) {
        _from = day;
        if (_to.isBefore(day)) _to = day;
      } else {
        _to = day;
      }
    });
  }

  Future<void> _run(Future<String> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
      _result = null;
    });
    try {
      final done = await action();
      if (mounted) showAppToast(context, done, tone: AppStatusTone.success);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _close() => _run(() async {
    final result = await ref
        .read(doctorScheduleActionsProvider)
        .closeRange(
          formatApiDate(_from),
          formatApiDate(_to),
          _reason.text.trim(),
        );
    if (mounted) setState(() => _result = result);
    return 'Đã đóng ${result.lockedSlots} khung giờ trống.';
  });

  Future<void> _reopen() => _run(() async {
    final count = await ref
        .read(doctorScheduleActionsProvider)
        .reopenRange(formatApiDate(_from), formatApiDate(_to));
    return 'Đã mở lại $count khung giờ.';
  });

  @override
  Widget build(BuildContext context) {
    final affected = _result?.affected ?? const [];
    return AppRouteBackScope(
      fallbackLocation: '/doctor/schedule',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(
            fallbackLocation: '/doctor/schedule',
          ),
          title: const Text('Báo nghỉ'),
        ),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.page),
            children: [
              if (_error != null) ...[
                AppErrorBanner(error: _error!),
                const SizedBox(height: AppSpacing.md),
              ],
              Text(
                'Đóng mọi khung giờ còn trống trong khoảng ngày này. Lịch đã đặt không bị hủy; nhân viên sẽ liên hệ người khám để đổi lịch.',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: context.colors.textSoft,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.xs,
                children: [
                  OutlinedButton.icon(
                    key: const Key('time-off-from'),
                    onPressed: () => unawaited(_pick(from: true)),
                    icon: const Icon(Icons.event_outlined),
                    label: Text('Từ ${_label(_from)}'),
                  ),
                  OutlinedButton.icon(
                    key: const Key('time-off-to'),
                    onPressed: () => unawaited(_pick(from: false)),
                    icon: const Icon(Icons.event_outlined),
                    label: Text('Đến ${_label(_to)}'),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                key: const Key('time-off-reason'),
                controller: _reason,
                maxLength: 200,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  labelText: 'Lý do nghỉ',
                  helperText: 'Hiện cho nhân viên, ví dụ: nghỉ phép năm.',
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              AppPrimaryButton(
                label: 'Đóng lịch',
                loading: _busy,
                onPressed: _busy || _reason.text.trim().length < 2
                    ? null
                    : () => unawaited(_close()),
              ),
              const SizedBox(height: AppSpacing.xs),
              TextButton(
                onPressed: _busy ? null : () => unawaited(_reopen()),
                child: const Text('Mở lại khung giờ đã khóa trong khoảng này'),
              ),
              if (affected.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.md),
                AppDetailSection(
                  title: '${affected.length} lịch đã đặt cần đổi',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (final item in affected)
                        InkWell(
                          onTap: () =>
                              context.push('/doctor/appointments/${item.id}'),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: AppSpacing.xs,
                            ),
                            child: Text(
                              '${item.patientName} · ${formatDateVi(item.date)} ${item.startTime}',
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
