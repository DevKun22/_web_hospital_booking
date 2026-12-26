import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_prescription_item_card.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_reason_dialog.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_tone.dart';

/// Soạn và theo dõi một đơn thuốc. Đơn nháp: thêm, sửa, xóa dòng thuốc, ghi chú, rồi phát hành hoặc hủy. Đơn đã phát hành:
/// dòng kho không cấp được thì đánh dấu mua ngoài hoặc hết hàng. Đơn lấy từ hồ sơ khám nên mọi thay đổi làm mới hồ sơ.
class DoctorPrescriptionScreen extends ConsumerWidget {
  const DoctorPrescriptionScreen({
    required this.recordId,
    required this.prescriptionId,
    super.key,
  });

  final String recordId;
  final String prescriptionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(doctorRecordDetailProvider(recordId));
    final user = ref.watch(doctorAuthControllerProvider).user;
    final record = detail.value;
    final rx = record?.prescriptions
        .where((item) => item.id == prescriptionId)
        .firstOrNull;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/doctor/records'),
        title: Text(rx?.code ?? 'Đơn thuốc'),
      ),
      body: detail.when(
        skipError: true,
        loading: () => const Padding(
          padding: EdgeInsets.all(AppSpacing.page),
          child: AppLoadingSkeleton(height: 220),
        ),
        error: (error, _) => AppLoadFailure(
          error: error,
          title: 'Không tải được đơn thuốc',
          onRetry: () => ref.invalidate(doctorRecordDetailProvider(recordId)),
        ),
        data: (_) => rx == null
            ? AppLoadFailure(
                error: const ApiException(
                  kind: ApiErrorKind.notFound,
                  message: 'Không tìm thấy đơn thuốc này trong hồ sơ.',
                ),
                title: 'Không có đơn thuốc',
                onRetry: () =>
                    ref.invalidate(doctorRecordDetailProvider(recordId)),
              )
            : _Body(
                recordId: recordId,
                rx: rx,
                canWrite: user?.can('prescription.write') ?? false,
              ),
      ),
      bottomNavigationBar:
          rx != null && (user?.can('prescription.write') ?? false)
          ? _Bar(recordId: recordId, rx: rx)
          : null,
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({
    required this.recordId,
    required this.rx,
    required this.canWrite,
  });

  final String recordId;
  final DoctorPrescription rx;
  final bool canWrite;

  Future<void> _editNote(BuildContext context, WidgetRef ref) async {
    final note = await showReasonDialog(
      context,
      title: 'Lời dặn của bác sĩ',
      label: 'Lời dặn chung cho đơn',
      confirmLabel: 'Lưu',
      initialValue: rx.note,
      minLength: 0,
    );
    if (note == null || !context.mounted) return;
    await runDoctorAction(
      context,
      () => ref
          .read(doctorRecordActionsProvider)
          .updatePrescriptionNote(recordId, rx.id, note),
      'Đã lưu lời dặn.',
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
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
            Expanded(child: Text(rx.code, style: text.headlineSmall)),
            AppStatusBadge(label: rx.statusLabel, tone: appTone(rx.statusTone)),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        AppDetailSection(
          title: 'Lời dặn',
          actionLabel: canWrite && rx.isDraft ? 'Sửa' : null,
          onAction: () => unawaited(_editNote(context, ref)),
          child: Text(
            rx.note ?? 'Chưa có lời dặn.',
            style: text.bodyMedium?.copyWith(
              color: rx.note == null ? colors.muted : null,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        AppDetailSection(
          title: 'Thuốc (${rx.items.length})',
          actionLabel: canWrite && rx.isDraft ? 'Thêm thuốc' : null,
          onAction: () => context.push(
            '/doctor/records/$recordId/prescriptions/${rx.id}/item',
          ),
          child: rx.items.isEmpty
              ? Text(
                  'Chưa có dòng thuốc. Thêm ít nhất một thuốc trước khi phát hành.',
                  style: text.bodyMedium?.copyWith(color: colors.muted),
                )
              : Column(
                  children: [
                    for (final item in rx.items)
                      DoctorPrescriptionItemCard(
                        key: Key('rx-item-${item.id}'),
                        item: item,
                        recordId: recordId,
                        prescriptionId: rx.id,
                        draft: canWrite && rx.isDraft,
                        issued: canWrite && rx.isIssued,
                      ),
                  ],
                ),
        ),
        if (rx.isIssued) ...[
          const SizedBox(height: AppSpacing.md),
          Text(
            'Đơn đã phát hành, dược sĩ sẽ cấp thuốc. Dòng kho không cấp được thì đánh dấu "mua ngoài" hoặc "hết hàng".',
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
        ],
      ],
    );
  }
}

/// Thanh dưới của đơn nháp (Hủy, Phát hành) hoặc đơn đã phát hành (Hủy đơn); đơn đã hủy thì không có.
class _Bar extends ConsumerStatefulWidget {
  const _Bar({required this.recordId, required this.rx});

  final String recordId;
  final DoctorPrescription rx;

  @override
  ConsumerState<_Bar> createState() => _BarState();
}

class _BarState extends ConsumerState<_Bar> {
  bool _busy = false;

  Future<void> _run(Future<Object?> Function() action, String done) async {
    setState(() => _busy = true);
    await runDoctorAction(context, action, done);
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _issue() async {
    final ok = await showAppConfirmDialog(
      context,
      title: 'Phát hành đơn?',
      message:
          'Dược sĩ sẽ thấy đơn để cấp thuốc và bạn không sửa được các dòng thuốc nữa.',
      confirmLabel: 'Phát hành',
    );
    if (!ok || !mounted) return;
    await _run(
      () => sendWithStockCheck(
        context,
        (acknowledge) => ref
            .read(doctorRecordActionsProvider)
            .issue(
              widget.recordId,
              widget.rx.id,
              acknowledgeShortage: acknowledge,
            ),
        confirmLabel: 'Vẫn phát hành',
      ),
      'Đã phát hành đơn thuốc.',
    );
  }

  /// Đơn đã thu tiền thuốc thì phải ghi lý do, vì khoản đó chuyển sang chờ hoàn cho người khám.
  Future<void> _cancel() => _run(() async {
    final actions = ref.read(doctorRecordActionsProvider);
    final collected = widget.rx.isIssued
        ? await actions.collectedOf(widget.rx.id)
        : 0;
    if (!mounted) return false;
    String? reason;
    if (collected > 0) {
      reason = await showReasonDialog(
        context,
        title: 'Hủy đơn đã thu tiền?',
        label: 'Lý do hủy',
        helper:
            'Đã thu ${formatVnd(collected)} tiền thuốc. Hủy xong khoản này chuyển sang chờ hoàn.',
        confirmLabel: 'Hủy đơn',
      );
      if (reason == null) return false;
    } else {
      final ok = await showAppConfirmDialog(
        context,
        title: 'Hủy đơn thuốc?',
        message: 'Đơn sẽ chuyển sang Đã hủy và không cấp thuốc nữa.',
        confirmLabel: 'Hủy đơn',
        cancelLabel: 'Giữ đơn',
        danger: true,
      );
      if (!ok) return false;
    }
    await actions.cancelPrescription(
      widget.recordId,
      widget.rx.id,
      reason: reason,
    );
    return true;
  }, 'Đã hủy đơn thuốc.');

  @override
  Widget build(BuildContext context) {
    final rx = widget.rx;
    if (!rx.isDraft && !rx.isIssued) return const SizedBox.shrink();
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
            Padding(
              padding: const EdgeInsets.only(right: AppSpacing.sm),
              child: OutlinedButton(
                key: const Key('rx-cancel'),
                onPressed: _busy ? null : () => unawaited(_cancel()),
                child: const Text('Hủy đơn'),
              ),
            ),
            if (rx.isDraft)
              Expanded(
                child: AppPrimaryButton(
                  key: const Key('rx-issue'),
                  label: 'Phát hành đơn',
                  icon: Icons.send_outlined,
                  loading: _busy,
                  onPressed: _busy || rx.items.isEmpty
                      ? null
                      : () => unawaited(_issue()),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
