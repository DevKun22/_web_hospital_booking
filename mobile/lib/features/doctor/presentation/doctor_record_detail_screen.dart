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
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_info_row.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_previous_records.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_menu.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_sections.dart';

/// Chi tiết một hồ sơ khám: nội dung khám, kết quả xét nghiệm và các đơn thuốc. Nút sửa, thêm và công bố chỉ hiện khi vai
/// có quyền (`record.edit`, `prescription.write`) và hồ sơ chưa lưu trữ.
class DoctorRecordDetailScreen extends ConsumerWidget {
  const DoctorRecordDetailScreen({required this.recordId, super.key});

  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(doctorRecordDetailProvider(recordId));
    final user = ref.watch(doctorAuthControllerProvider).user;
    return AppRouteBackScope(
      fallbackLocation: '/doctor/records',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(
            fallbackLocation: '/doctor/records',
          ),
          title: const Text('Hồ sơ khám'),
          actions: [
            if (detail.hasValue &&
                (user?.can('record.archive') ?? false) &&
                detail.requireValue.status != 'ARCHIVED')
              DoctorRecordMenu(record: detail.requireValue),
          ],
        ),
        body: detail.when(
          loading: () => const Padding(
            padding: EdgeInsets.all(AppSpacing.page),
            child: AppLoadingSkeleton(height: 220),
          ),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được hồ sơ',
            onRetry: () => ref.invalidate(doctorRecordDetailProvider(recordId)),
          ),
          data: (record) => RefreshIndicator(
            onRefresh: () =>
                ref.refresh(doctorRecordDetailProvider(recordId).future),
            child: _Body(record: record, canDo: user?.can),
          ),
        ),
        bottomNavigationBar:
            detail.hasValue && (user?.can('record.edit') ?? false)
            ? _PublishBar(record: detail.requireValue)
            : null,
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.record, required this.canDo});

  final DoctorRecord record;
  final bool Function(String permission)? canDo;

  bool _can(String permission) => canDo?.call(permission) ?? false;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final date = record.appointmentDate;
    final editable = _can('record.edit') && record.status != 'ARCHIVED';
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        AppSpacing.xs,
        AppSpacing.page,
        AppSpacing.xl,
      ),
      children: [
        Row(
          children: [
            Expanded(
              child: Text(record.patientName, style: text.headlineSmall),
            ),
            DoctorRecordBadge(record: record),
          ],
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Mã hồ sơ ${record.recordCode}',
          style: text.bodySmall?.copyWith(color: colors.muted),
        ),
        const SizedBox(height: AppSpacing.md),
        AppDetailSection(
          title: 'Buổi khám',
          actionLabel: 'Xem lịch hẹn',
          onAction: () =>
              context.push('/doctor/appointments/${record.appointmentId}'),
          child: Column(
            children: [
              DoctorInfoRow('Mã lịch', record.bookingCode),
              if (record.startTime != null)
                DoctorInfoRow(
                  'Thời gian',
                  '${record.startTime} - ${record.endTime ?? ''}'
                      '${date == null ? '' : ' · ${formatDateVi(formatApiDate(date))}'}',
                ),
              if (record.publishedAt != null)
                DoctorInfoRow(
                  'Công bố',
                  formatRelativeVietnamTime(record.publishedAt!),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        DoctorRecordContentSection(record: record, editable: editable),
        const SizedBox(height: AppSpacing.sm),
        DoctorPreviousRecordsSection(recordId: record.id),
        const SizedBox(height: AppSpacing.sm),
        DoctorLabSection(record: record, editable: editable),
        if (record.prescriptionAccess) ...[
          const SizedBox(height: AppSpacing.sm),
          DoctorPrescriptionsSection(
            record: record,
            canWrite: _can('prescription.write') && record.status != 'ARCHIVED',
          ),
        ],
      ],
    );
  }
}

/// Thanh dưới: công bố hồ sơ cho người khám khi còn nháp và đã bắt đầu khám; không có việc gì thì không hiện.
class _PublishBar extends ConsumerStatefulWidget {
  const _PublishBar({required this.record});

  final DoctorRecord record;

  @override
  ConsumerState<_PublishBar> createState() => _PublishBarState();
}

class _PublishBarState extends ConsumerState<_PublishBar> {
  bool _busy = false;

  Future<void> _publish() async {
    final record = widget.record;
    final ok = await showAppConfirmDialog(
      context,
      title: 'Công bố hồ sơ?',
      message: record.diagnosis == null && record.treatment == null
          ? 'Hồ sơ chưa có chẩn đoán hoặc hướng điều trị. Người khám sẽ nhận được thông báo và xem được hồ sơ ngay.'
          : 'Người khám sẽ nhận được thông báo và xem được hồ sơ ngay.',
      confirmLabel: 'Công bố',
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      await ref.read(doctorRecordActionsProvider).publish(record.id);
      if (mounted) {
        showAppToast(
          context,
          'Đã công bố hồ sơ cho người khám.',
          tone: AppStatusTone.success,
        );
      }
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.record.canPublish) return const SizedBox.shrink();
    return DecoratedBox(
      decoration: BoxDecoration(
        color: context.colors.surface,
        border: Border(top: BorderSide(color: context.colors.divider)),
      ),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.all(AppSpacing.md),
        child: AppPrimaryButton(
          key: const Key('doctor-record-publish'),
          label: 'Công bố cho người khám',
          icon: Icons.send_outlined,
          loading: _busy,
          onPressed: _busy ? null : () => unawaited(_publish()),
        ),
      ),
    );
  }
}
