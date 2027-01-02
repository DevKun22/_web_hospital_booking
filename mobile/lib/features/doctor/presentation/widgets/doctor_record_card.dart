import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_publish.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_tone.dart';

/// Nhãn trạng thái hồ sơ khám (Nháp, Đã công bố, Đã lưu trữ).
class DoctorRecordBadge extends StatelessWidget {
  const DoctorRecordBadge({required this.record, super.key});

  final DoctorRecord record;

  @override
  Widget build(BuildContext context) => AppStatusBadge(
    label: record.statusLabel,
    tone: appTone(record.statusTone),
  );
}

/// Thẻ một hồ sơ khám ở danh sách. Hồ sơ chưa công bố ghi rõ còn thiếu gì và có nút làm ngay; chạm mở ca khám.
class DoctorRecordCard extends ConsumerWidget {
  const DoctorRecordCard({required this.record, super.key});

  final DoctorRecord record;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final date = record.appointmentDate;
    final time = record.startTime == null
        ? null
        : '${record.startTime} - ${record.endTime ?? ''}';
    final missing = record.missingLabel;
    final canEdit =
        record.isDraft &&
        (ref.watch(doctorAuthControllerProvider).user?.can('record.edit') ??
            false);
    void openVisit() => openScreen(
      GoRouter.of(context),
      '/doctor/appointments/${record.appointmentId}',
    );
    return AppRecordCard(
      title: record.patientName,
      code: [
        if (date != null) formatDateVi(formatApiDate(date)),
        ?time,
      ].join(' · '),
      badge: DoctorRecordBadge(record: record),
      subtitles: [
        record.diagnosis ??
            (record.isDraft ? 'Chưa ghi chẩn đoán' : 'Không có chẩn đoán'),
        if (record.isDraft)
          missing == null ? 'Đủ nội dung' : 'Còn thiếu: $missing',
      ],
      extra: canEdit
          ? Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                if (missing == null && record.canPublish)
                  FilledButton(
                    key: Key('doctor-publish-${record.id}'),
                    onPressed: () =>
                        unawaited(publishDoctorRecord(context, ref, record)),
                    child: const Text('Công bố'),
                  )
                else
                  FilledButton(
                    onPressed: () => record.gaps.contains('CONCLUSION')
                        ? context.push('/doctor/records/${record.id}/edit')
                        : openVisit(),
                    child: const Text('Ghi tiếp'),
                  ),
                OutlinedButton(
                  onPressed: openVisit,
                  child: const Text('Xem ca khám'),
                ),
              ],
            )
          : null,
      onTap: openVisit,
    );
  }
}
