import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';

/// Chi tiết một lịch hẹn: người khám, lý do, thông tin sức khỏe (nếu vai được xem) và các thao tác theo trạng thái:
/// Bắt đầu khám (đã đến), Hoàn tất khám (đang khám), Hủy lịch. Nút chỉ hiện khi đúng trạng thái và vai có quyền.
class DoctorAppointmentDetailScreen extends ConsumerWidget {
  const DoctorAppointmentDetailScreen({required this.appointmentId, super.key});

  final String appointmentId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(doctorAppointmentDetailProvider(appointmentId));
    final user = ref.watch(doctorAuthControllerProvider).user;
    return AppRouteBackScope(
      fallbackLocation: '/doctor/appointments',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(
            fallbackLocation: '/doctor/appointments',
          ),
          title: const Text('Chi tiết lịch hẹn'),
        ),
        body: detail.when(
          loading: () => const Padding(
            padding: EdgeInsets.all(AppSpacing.page),
            child: AppLoadingSkeleton(height: 220),
          ),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được lịch hẹn',
            onRetry: () =>
                ref.invalidate(doctorAppointmentDetailProvider(appointmentId)),
          ),
          data: (item) => _Body(item: item),
        ),
        bottomNavigationBar: detail.hasValue
            ? _Actions(item: detail.requireValue, canDo: user?.can)
            : null,
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.item});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final date = item.date;
    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        AppSpacing.xs,
        AppSpacing.page,
        AppSpacing.xl,
      ),
      children: [
        Row(
          children: [
            Expanded(child: Text(item.patientName, style: text.headlineSmall)),
            DoctorStatusBadge(item: item),
          ],
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Mã lịch ${item.bookingCode}',
          style: text.bodySmall?.copyWith(color: colors.muted),
        ),
        const SizedBox(height: AppSpacing.md),
        AppDetailSection(
          title: 'Buổi khám',
          child: Column(
            children: [
              _Row(
                'Thời gian',
                '${item.startTime} - ${item.endTime}'
                    '${date == null ? '' : ' · ${formatDateVi(formatApiDate(date))}'}',
              ),
              if (item.facilityName != null) _Row('Cơ sở', item.facilityName!),
              if (item.reason != null) _Row('Lý do khám', item.reason!),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        AppDetailSection(
          title: 'Người khám',
          child: Column(
            children: [
              if (item.patientPhone != null)
                _Row('Điện thoại', item.patientPhone!),
              if (item.patientGender != null)
                _Row('Giới tính', _gender(item.patientGender!)),
              if (item.patientDateOfBirth != null)
                _Row(
                  'Ngày sinh',
                  formatDateVi(formatApiDate(item.patientDateOfBirth!)),
                ),
              _Row('BHYT', item.hasBhyt ? 'Có' : 'Không'),
            ],
          ),
        ),
        if (item.hasClinicalInfo) ...[
          const SizedBox(height: AppSpacing.sm),
          AppDetailSection(
            title: 'Thông tin sức khỏe',
            child: Column(
              children: [
                if (item.allergies != null) _Row('Dị ứng', item.allergies!),
                if (item.medicalHistory != null)
                  _Row('Tiền sử bệnh', item.medicalHistory!),
                if (item.familyHistory != null)
                  _Row('Tiền sử gia đình', item.familyHistory!),
              ],
            ),
          ),
        ],
        if (item.awaitsCheckIn) ...[
          const SizedBox(height: AppSpacing.md),
          Text(
            'Chờ lễ tân check-in khi người khám đến, sau đó mới bắt đầu khám được.',
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
        ],
      ],
    );
  }

  String _gender(String value) => switch (value) {
    'MALE' => 'Nam',
    'FEMALE' => 'Nữ',
    _ => 'Khác',
  };
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 112,
            child: Text(
              label,
              style: text.bodySmall?.copyWith(color: context.colors.muted),
            ),
          ),
          Expanded(child: Text(value, style: text.bodyMedium)),
        ],
      ),
    );
  }
}

/// Thanh thao tác dưới đáy; không có thao tác nào hợp lệ thì không hiện.
class _Actions extends ConsumerStatefulWidget {
  const _Actions({required this.item, required this.canDo});

  final DoctorAppointment item;
  final bool Function(String permission)? canDo;

  @override
  ConsumerState<_Actions> createState() => _ActionsState();
}

class _ActionsState extends ConsumerState<_Actions> {
  bool _busy = false;

  bool _can(String permission) => widget.canDo?.call(permission) ?? false;

  Future<void> _run(
    Future<DoctorAppointment> Function(DoctorAppointmentActions actions) action,
    String done,
  ) async {
    setState(() => _busy = true);
    try {
      await action(ref.read(doctorAppointmentActionsProvider));
      if (mounted) showAppToast(context, done, tone: AppStatusTone.success);
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _complete() async {
    final ok = await showAppConfirmDialog(
      context,
      title: 'Hoàn tất khám?',
      message:
          'Lịch chuyển sang Hoàn tất và hóa đơn được lập cho lễ tân thu tiền. Không hoàn tác được.',
      confirmLabel: 'Hoàn tất',
    );
    if (ok && mounted) {
      await _run(
        (actions) => actions.complete(widget.item.id),
        'Đã hoàn tất buổi khám.',
      );
    }
  }

  Future<void> _cancel() async {
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const _CancelReasonDialog(),
    );
    if (reason != null && mounted) {
      await _run(
        (actions) => actions.cancel(widget.item.id, reason),
        'Đã hủy lịch hẹn.',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final canStart = item.canStart && _can('appointment.exam_start');
    final canComplete = item.canComplete && _can('appointment.exam_finish');
    final canCancel = item.canCancel && _can('appointment.cancel');
    if (!canStart && !canComplete && !canCancel) return const SizedBox.shrink();
    return DecoratedBox(
      decoration: BoxDecoration(
        color: context.colors.surface,
        border: Border(top: BorderSide(color: context.colors.divider)),
      ),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          children: [
            if (canCancel)
              Padding(
                padding: const EdgeInsets.only(right: AppSpacing.sm),
                child: OutlinedButton(
                  key: const Key('doctor-appointment-cancel'),
                  onPressed: _busy ? null : () => unawaited(_cancel()),
                  child: const Text('Hủy lịch'),
                ),
              ),
            if (canStart)
              Expanded(
                child: AppPrimaryButton(
                  label: 'Bắt đầu khám',
                  icon: Icons.play_arrow_outlined,
                  loading: _busy,
                  onPressed: _busy
                      ? null
                      : () => unawaited(
                          _run(
                            (actions) => actions.start(item.id),
                            'Đã bắt đầu khám, hồ sơ khám nháp đã được tạo.',
                          ),
                        ),
                ),
              ),
            if (canComplete)
              Expanded(
                child: AppPrimaryButton(
                  label: 'Hoàn tất khám',
                  icon: Icons.check_outlined,
                  loading: _busy,
                  onPressed: _busy ? null : () => unawaited(_complete()),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _CancelReasonDialog extends StatefulWidget {
  const _CancelReasonDialog();

  @override
  State<_CancelReasonDialog> createState() => _CancelReasonDialogState();
}

class _CancelReasonDialogState extends State<_CancelReasonDialog> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Hủy lịch hẹn'),
    content: TextField(
      key: const Key('doctor-cancel-reason'),
      controller: _controller,
      maxLines: 3,
      onChanged: (_) => setState(() {}),
      decoration: const InputDecoration(
        labelText: 'Lý do hủy',
        helperText: 'Người khám sẽ nhận được thông báo kèm lý do này.',
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Giữ lịch'),
      ),
      FilledButton(
        onPressed: _controller.text.trim().length < 2
            ? null
            : () => Navigator.pop(context, _controller.text.trim()),
        child: const Text('Hủy lịch'),
      ),
    ],
  );
}
