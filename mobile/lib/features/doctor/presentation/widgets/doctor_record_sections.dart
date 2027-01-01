import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_info_row.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_tone.dart';

/// Khối "Nội dung khám": triệu chứng, chẩn đoán, hướng điều trị, ghi chú. Chưa ghi gì thì hiện lời nhắc.
class DoctorRecordContentSection extends StatelessWidget {
  const DoctorRecordContentSection({
    required this.record,
    required this.editable,
    super.key,
  });

  final DoctorRecord record;
  final bool editable;

  @override
  Widget build(BuildContext context) => AppDetailSection(
    title: 'Nội dung khám',
    actionLabel: editable ? (record.hasContent ? 'Sửa' : 'Ghi') : null,
    onAction: () => context.push('/doctor/records/${record.id}/edit'),
    child: record.hasContent || record.followUpOf != null
        ? Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (record.followUpOf case final previous?) ...[
                DoctorInfoRow(
                  'Tái khám theo hẹn',
                  [
                    'Khám lần trước ngày ${formatDateVi(previous.date)}',
                    ?previous.diagnosis,
                  ].join(' · '),
                ),
                TextButton(
                  onPressed: () =>
                      context.push('/doctor/records/${previous.id}'),
                  child: Text('Mở hồ sơ ${previous.recordCode}'),
                ),
              ],
              if (record.symptoms != null)
                DoctorInfoRow('Triệu chứng', record.symptoms!),
              if (record.diagnosis != null)
                DoctorInfoRow('Chẩn đoán', record.diagnosis!),
              if (record.treatment != null)
                DoctorInfoRow('Hướng điều trị', record.treatment!),
              if (record.doctorNotes != null)
                DoctorInfoRow('Ghi chú', record.doctorNotes!),
              if (record.followUpDate != null)
                DoctorInfoRow(
                  'Hẹn tái khám',
                  [
                    formatDateVi(record.followUpDate!),
                    ?record.followUpNote,
                  ].join(' · '),
                ),
            ],
          )
        : Text(
            'Chưa ghi nội dung khám.',
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: context.colors.muted),
          ),
  );
}

/// Khối "Tệp kết quả": tệp chung của hồ sơ, mở xem trong app.
class DoctorResultFileSection extends StatelessWidget {
  const DoctorResultFileSection({required this.record, super.key});

  final DoctorRecord record;

  @override
  Widget build(BuildContext context) => AppDetailSection(
    title: 'Tệp kết quả',
    actionLabel: 'Xem',
    onAction: () => context.push('/doctor/records/${record.id}/file'),
    child: Text(
      'Hồ sơ có tệp kết quả kèm theo.',
      style: Theme.of(context).textTheme.bodyMedium,
    ),
  );
}

/// Khối "Xét nghiệm": các kết quả đã nhập; chạm một dòng để sửa (khi được phép), chạm biểu tượng tệp để xem tệp.
class DoctorLabSection extends StatelessWidget {
  const DoctorLabSection({
    required this.record,
    required this.editable,
    super.key,
  });

  final DoctorRecord record;
  final bool editable;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppDetailSection(
      title: 'Xét nghiệm (${record.labResults.length})',
      actionLabel: editable ? 'Thêm' : null,
      onAction: () => context.push('/doctor/records/${record.id}/lab'),
      child: record.labResults.isEmpty
          ? Text(
              'Chưa có kết quả xét nghiệm.',
              style: text.bodyMedium?.copyWith(color: colors.muted),
            )
          : Column(
              children: [
                for (final lab in record.labResults)
                  InkWell(
                    key: Key('doctor-lab-${lab.id}'),
                    onTap: editable
                        ? () => context.push(
                            '/doctor/records/${record.id}/lab',
                            extra: lab,
                          )
                        : null,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        vertical: AppSpacing.xs,
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(lab.testName, style: text.titleSmall),
                                if (lab.valueLabel != null)
                                  Text(lab.valueLabel!, style: text.bodyMedium),
                                if (lab.referenceRange != null)
                                  Text(
                                    'Tham chiếu: ${lab.referenceRange}',
                                    style: text.bodySmall?.copyWith(
                                      color: colors.muted,
                                    ),
                                  ),
                                if (lab.conclusion != null)
                                  Text(
                                    lab.conclusion!,
                                    style: text.bodySmall?.copyWith(
                                      color: colors.textSoft,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          if (lab.hasFile)
                            IconButton(
                              key: Key('doctor-lab-file-${lab.id}'),
                              tooltip: 'Xem tệp',
                              onPressed: () => context.push(
                                '/doctor/records/${record.id}/lab/${lab.id}/file',
                                extra: lab.fileUrl,
                              ),
                              icon: Icon(
                                Icons.attach_file_outlined,
                                color: colors.primary,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

/// Khối "Đơn thuốc": các đơn của hồ sơ; "Kê đơn" tạo đơn nháp rồi mở màn soạn đơn.
class DoctorPrescriptionsSection extends ConsumerStatefulWidget {
  const DoctorPrescriptionsSection({
    required this.record,
    required this.canWrite,
    super.key,
  });

  final DoctorRecord record;
  final bool canWrite;

  @override
  ConsumerState<DoctorPrescriptionsSection> createState() =>
      _DoctorPrescriptionsSectionState();
}

class _DoctorPrescriptionsSectionState
    extends ConsumerState<DoctorPrescriptionsSection> {
  bool _creating = false;

  Future<void> _create() async {
    setState(() => _creating = true);
    try {
      final id = await ref
          .read(doctorRecordActionsProvider)
          .createPrescription(widget.record.id);
      if (mounted) {
        unawaited(
          context.push('/doctor/records/${widget.record.id}/prescriptions/$id'),
        );
      }
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final record = widget.record;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppDetailSection(
      title: 'Đơn thuốc (${record.prescriptions.length})',
      actionLabel: widget.canWrite && !_creating ? 'Kê đơn' : null,
      onAction: () => unawaited(_create()),
      child: record.prescriptions.isEmpty
          ? Text(
              'Chưa có đơn thuốc.',
              style: text.bodyMedium?.copyWith(color: colors.muted),
            )
          : Column(
              children: [
                for (final rx in record.prescriptions)
                  InkWell(
                    key: Key('doctor-rx-${rx.id}'),
                    onTap: () => context.push(
                      '/doctor/records/${record.id}/prescriptions/${rx.id}',
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        vertical: AppSpacing.xs,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Wrap(
                                  spacing: AppSpacing.xs,
                                  runSpacing: AppSpacing.xxs,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    Text(rx.code, style: text.titleSmall),
                                    AppStatusBadge(
                                      label: rx.statusLabel,
                                      tone: appTone(rx.statusTone),
                                    ),
                                  ],
                                ),
                                Text(
                                  rx.items.isEmpty
                                      ? 'Chưa có dòng thuốc'
                                      : rx.items
                                            .map((item) => item.medicineName)
                                            .join(', '),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: text.bodySmall?.copyWith(
                                    color: colors.muted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Icon(
                            Icons.chevron_right_outlined,
                            color: colors.muted,
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}
