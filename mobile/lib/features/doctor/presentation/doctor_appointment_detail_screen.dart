import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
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
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_info_row.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_reason_dialog.dart';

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
          data: (item) => _Body(
            item: item,
            canViewRecord: user?.can('record.view') ?? false,
          ),
        ),
        bottomNavigationBar: detail.hasValue
            ? _Actions(item: detail.requireValue, canDo: user?.can)
            : null,
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.item, required this.canViewRecord});

  final DoctorAppointment item;
  final bool canViewRecord;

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
              DoctorInfoRow(
                'Thời gian',
                '${item.startTime} - ${item.endTime}'
                    '${date == null ? '' : ' · ${formatDateVi(formatApiDate(date))}'}',
              ),
              if (item.facilityName != null)
                DoctorInfoRow('Cơ sở', item.facilityName!),
              if (item.reason != null)
                DoctorInfoRow('Lý do khám', item.reason!),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        AppDetailSection(
          title: 'Người khám',
          child: Column(
            children: [
              if (item.patientPhone != null)
                DoctorInfoRow('Điện thoại', item.patientPhone!),
              if (item.patientGender != null)
                DoctorInfoRow('Giới tính', _gender(item.patientGender!)),
              if (item.patientDateOfBirth != null)
                DoctorInfoRow(
                  'Ngày sinh',
                  formatDateVi(formatApiDate(item.patientDateOfBirth!)),
                ),
              DoctorInfoRow('BHYT', item.hasBhyt ? 'Có' : 'Không'),
            ],
          ),
        ),
        if (item.hasClinicalInfo) ...[
          const SizedBox(height: AppSpacing.sm),
          AppDetailSection(
            title: 'Thông tin sức khỏe',
            child: Column(
              children: [
                if (item.allergies != null)
                  DoctorInfoRow('Dị ứng', item.allergies!),
                if (item.medicalHistory != null)
                  DoctorInfoRow('Tiền sử bệnh', item.medicalHistory!),
                if (item.familyHistory != null)
                  DoctorInfoRow('Tiền sử gia đình', item.familyHistory!),
              ],
            ),
          ),
        ],
        if (canViewRecord &&
            const {'IN_PROGRESS', 'COMPLETED'}.contains(item.status)) ...[
          const SizedBox(height: AppSpacing.sm),
          _RecordEntry(item: item),
        ],
        if (item.awaitsCheckIn) ...[
          const SizedBox(height: AppSpacing.md),
          Text(
            'Chờ lễ tân tiếp nhận khi người khám đến, sau đó mới bắt đầu khám được.',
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

/// Lối vào hồ sơ khám của lịch này (có từ khi bắt đầu khám): hiện trạng thái hồ sơ và mở màn chi tiết.
class _RecordEntry extends ConsumerWidget {
  const _RecordEntry({required this.item});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final record = ref.watch(
      doctorRecordOfAppointmentProvider((
        appointmentId: item.id,
        bookingCode: item.bookingCode,
      )),
    );
    final text = Theme.of(context).textTheme;
    return AppDetailSection(
      title: 'Hồ sơ khám',
      child: record.when(
        loading: () => const AppLoadingSkeleton(height: 56),
        error: (_, _) => Text(
          'Không tải được hồ sơ. Kéo xuống để thử lại.',
          style: text.bodyMedium?.copyWith(color: context.colors.muted),
        ),
        data: (value) => value == null
            ? Text(
                'Chưa có hồ sơ khám.',
                style: text.bodyMedium?.copyWith(color: context.colors.muted),
              )
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      DoctorRecordBadge(record: value),
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(
                        child: Text(
                          value.recordCode,
                          style: text.bodySmall?.copyWith(
                            color: context.colors.muted,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    value.diagnosis ?? 'Chưa ghi chẩn đoán',
                    style: text.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  AppPrimaryButton(
                    key: const Key('doctor-open-record'),
                    label: 'Mở hồ sơ khám',
                    icon: Icons.folder_open_outlined,
                    variant: AppButtonVariant.secondary,
                    onPressed: () =>
                        context.push('/doctor/records/${value.id}'),
                  ),
                ],
              ),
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
          'Lịch chuyển sang Đã khám xong và hóa đơn được lập cho lễ tân thu tiền. Không hoàn tác được.',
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
    final reason = await showReasonDialog(
      context,
      title: 'Hủy lịch hẹn',
      label: 'Lý do hủy',
      helper: 'Người khám sẽ nhận được thông báo kèm lý do này.',
      confirmLabel: 'Hủy lịch',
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
