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
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_info_row.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_previous_records.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_publish.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_menu.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_sections.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_reason_dialog.dart';

/// Ca khám: một màn cho cả buổi khám, từ người khám và lý do đến lần khám trước, nội dung khám, xét nghiệm, đơn thuốc và
/// nút hoàn tất. Phần hồ sơ có từ khi bắt đầu khám; nút chỉ hiện khi đúng trạng thái và vai có quyền.
class DoctorAppointmentDetailScreen extends ConsumerWidget {
  const DoctorAppointmentDetailScreen({required this.appointmentId, super.key});

  final String appointmentId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(doctorAppointmentDetailProvider(appointmentId));
    final user = ref.watch(doctorAuthControllerProvider).user;
    final item = detail.value;
    final hasRecord =
        item != null &&
        (user?.can('record.view') ?? false) &&
        const {'IN_PROGRESS', 'COMPLETED'}.contains(item.status);
    final record = hasRecord
        ? ref.watch(doctorRecordOfAppointmentProvider(_recordKey(item)))
        : null;
    return AppRouteBackScope(
      fallbackLocation: '/doctor',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(fallbackLocation: '/doctor'),
          title: const Text('Ca khám'),
          actions: [
            if (record?.value case final value?
                when value.status != 'ARCHIVED' &&
                    (user?.can('record.archive') ?? false))
              DoctorRecordMenu(record: value),
          ],
        ),
        body: detail.when(
          skipError: true,
          loading: () => const Padding(
            padding: EdgeInsets.all(AppSpacing.page),
            child: AppLoadingSkeleton(height: 220),
          ),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được ca khám',
            onRetry: () =>
                ref.invalidate(doctorAppointmentDetailProvider(appointmentId)),
          ),
          data: (item) => RefreshIndicator(
            onRefresh: () {
              ref.invalidate(doctorRecordOfAppointmentProvider);
              return ref.refresh(
                doctorAppointmentDetailProvider(appointmentId).future,
              );
            },
            child: _Body(item: item, record: record, canDo: user?.can),
          ),
        ),
        bottomNavigationBar: item == null
            ? null
            : _Actions(item: item, record: record?.value, canDo: user?.can),
      ),
    );
  }
}

DoctorAppointmentKey _recordKey(DoctorAppointment item) =>
    (appointmentId: item.id, bookingCode: item.bookingCode);

class _Body extends ConsumerWidget {
  const _Body({required this.item, required this.record, required this.canDo});

  final DoctorAppointment item;

  /// Null khi chưa bắt đầu khám hoặc vai không được xem hồ sơ.
  final AsyncValue<DoctorRecord?>? record;
  final bool Function(String permission)? canDo;

  bool _can(String permission) => canDo?.call(permission) ?? false;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final date = item.date;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        AppSpacing.xs,
        AppSpacing.page,
        AppSpacing.xl,
      ),
      children: [
        Text(item.patientName, style: text.headlineSmall),
        const SizedBox(height: AppSpacing.xxs),
        Wrap(
          spacing: AppSpacing.xs,
          runSpacing: AppSpacing.xxs,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            DoctorStatusBadge(item: item),
            if (record?.value case final value?)
              DoctorRecordBadge(record: value),
            Text(
              '${item.startTime} - ${item.endTime}'
              '${date == null ? '' : ' · ${formatDateVi(formatApiDate(date))}'}',
              style: text.bodyMedium?.copyWith(color: colors.textSoft),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        AppDetailSection(
          title: 'Người khám',
          child: Column(
            children: [
              if (item.reason != null)
                DoctorInfoRow('Lý do khám', item.reason!),
              if (item.allergies != null)
                DoctorInfoRow('Dị ứng', item.allergies!),
              if (item.medicalHistory != null)
                DoctorInfoRow('Tiền sử', item.medicalHistory!),
              if (item.familyHistory != null)
                DoctorInfoRow('Tiền sử gia đình', item.familyHistory!),
              if (item.patientGender != null)
                DoctorInfoRow('Giới tính', _gender(item.patientGender!)),
              if (item.patientDateOfBirth != null)
                DoctorInfoRow(
                  'Ngày sinh',
                  formatDateVi(formatApiDate(item.patientDateOfBirth!)),
                ),
              if (item.patientPhone != null)
                DoctorInfoRow('Điện thoại', item.patientPhone!),
              DoctorInfoRow('BHYT', item.hasBhyt ? 'Có' : 'Không'),
              DoctorInfoRow('Mã lịch', item.bookingCode),
            ],
          ),
        ),
        if (record != null) ..._recordSections(context, ref, record!),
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

  List<Widget> _recordSections(
    BuildContext context,
    WidgetRef ref,
    AsyncValue<DoctorRecord?> state,
  ) {
    const gap = SizedBox(height: AppSpacing.sm);
    final value = state.value;
    if (value == null) {
      return [
        gap,
        if (state.hasError)
          AppLoadFailure(
            inline: true,
            error: state.error!,
            title: 'Không tải được hồ sơ khám',
            onRetry: () => ref.invalidate(doctorRecordOfAppointmentProvider),
          )
        else if (state.isLoading)
          const AppLoadingSkeleton(height: 120)
        else
          const AppDetailSection(
            title: 'Hồ sơ khám',
            child: Text('Chưa có hồ sơ khám.'),
          ),
      ];
    }
    final open = value.status != 'ARCHIVED';
    final editable = open && _can('record.edit');
    return [
      gap,
      DoctorPreviousRecordsSection(recordId: value.id),
      gap,
      DoctorRecordContentSection(record: value, editable: editable),
      gap,
      DoctorLabSection(record: value, editable: editable),
      if (value.hasResultFile) ...[gap, DoctorResultFileSection(record: value)],
      if (value.prescriptionAccess) ...[
        gap,
        DoctorPrescriptionsSection(
          record: value,
          canWrite: open && _can('prescription.write'),
        ),
      ],
    ];
  }

  String _gender(String value) => switch (value) {
    'MALE' => 'Nam',
    'FEMALE' => 'Nữ',
    _ => 'Khác',
  };
}

/// Thanh thao tác dưới đáy; không có thao tác nào hợp lệ thì không hiện.
class _Actions extends ConsumerStatefulWidget {
  const _Actions({
    required this.item,
    required this.record,
    required this.canDo,
  });

  final DoctorAppointment item;
  final DoctorRecord? record;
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
    final gaps = widget.record?.gaps ?? const [];
    final noConclusion = gaps.contains('CONCLUSION');
    final ok = await showAppConfirmDialog(
      context,
      title: 'Hoàn tất khám?',
      message: [
        if (noConclusion) 'Còn thiếu: chẩn đoán hoặc hướng điều trị.',
        if (gaps.contains('DRAFT_PRESCRIPTION'))
          'Đơn thuốc nháp đã có thuốc sẽ được phát hành cho dược sĩ.',
        'Lịch chuyển sang Đã khám xong và hóa đơn được lập cho lễ tân thu tiền. Không hoàn tác được.',
      ].join(' '),
      confirmLabel: noConclusion ? 'Vẫn hoàn tất' : 'Hoàn tất',
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    final actions = ref.read(doctorAppointmentActionsProvider);
    await runDoctorAction(
      context,
      () => sendWithStockCheck(
        context,
        (acknowledge) =>
            actions.complete(widget.item.id, acknowledgeShortage: acknowledge),
        confirmLabel: 'Vẫn hoàn tất',
      ),
      'Đã hoàn tất buổi khám.',
    );
    if (mounted) setState(() => _busy = false);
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
    final record = widget.record;
    final canPublish =
        !canComplete &&
        record != null &&
        record.canPublish &&
        _can('record.edit');
    if (!canStart && !canComplete && !canCancel && !canPublish) {
      return const SizedBox.shrink();
    }
    final missing = canComplete || canPublish ? record?.missingLabel : null;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: context.colors.surface,
        border: Border(top: BorderSide(color: context.colors.divider)),
      ),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (missing != null)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                child: Text(
                  'Còn thiếu: $missing',
                  key: const Key('doctor-missing'),
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: context.colors.warning,
                  ),
                ),
              ),
            Row(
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
                                'Đã bắt đầu khám.',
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
                if (canPublish)
                  Expanded(
                    child: AppPrimaryButton(
                      key: const Key('doctor-record-publish'),
                      label: 'Công bố cho người khám',
                      icon: Icons.send_outlined,
                      onPressed: () =>
                          unawaited(publishDoctorRecord(context, ref, record)),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
