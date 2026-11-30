import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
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

/// Thẻ một hồ sơ khám ở danh sách: người khám, chẩn đoán (hoặc lời nhắc điền), ngày giờ khám; chạm mở chi tiết.
class DoctorRecordCard extends StatelessWidget {
  const DoctorRecordCard({required this.record, super.key});

  final DoctorRecord record;

  @override
  Widget build(BuildContext context) {
    final date = record.appointmentDate;
    final time = record.startTime == null
        ? null
        : '${record.startTime} - ${record.endTime ?? ''}';
    return AppRecordCard(
      title: record.patientName,
      code: record.recordCode,
      badge: DoctorRecordBadge(record: record),
      subtitles: [
        record.diagnosis ??
            (record.isDraft ? 'Chưa ghi chẩn đoán' : 'Không có chẩn đoán'),
      ],
      meta: [
        if (date != null || time != null)
          AppRecordMeta(
            Icons.schedule_outlined,
            [
              if (date != null) formatDateVi(formatApiDate(date)),
              ?time,
            ].join(' · '),
          ),
        AppRecordMeta(Icons.confirmation_number_outlined, record.bookingCode),
      ],
      onTap: () => context.push('/doctor/records/${record.id}'),
    );
  }
}
