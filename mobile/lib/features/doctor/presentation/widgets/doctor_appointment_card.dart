import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Nhãn trạng thái lịch hẹn: nhãn tiếng Việt và tông màu theo trạng thái.
class DoctorStatusBadge extends StatelessWidget {
  const DoctorStatusBadge({required this.item, super.key});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context) => AppStatusBadge(
    label: item.statusLabel,
    tone: switch (item.statusTone) {
      DoctorStatusTone.success => AppStatusTone.success,
      DoctorStatusTone.info => AppStatusTone.info,
      DoctorStatusTone.warning => AppStatusTone.warning,
      DoctorStatusTone.danger => AppStatusTone.danger,
    },
  );
}

/// Thẻ một lịch hẹn ở danh sách và màn Hôm nay; chạm mở chi tiết.
class DoctorAppointmentCard extends StatelessWidget {
  const DoctorAppointmentCard({required this.item, super.key});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context) => AppRecordCard(
    title: item.patientName,
    code: item.bookingCode,
    badge: DoctorStatusBadge(item: item),
    subtitles: [
      if (item.isOverdue(vietnamToday()))
        'Quá hạn: đã qua ngày khám, chưa hoàn tất',
      if (item.reason != null) item.reason!,
    ],
    meta: [
      AppRecordMeta(
        Icons.schedule_outlined,
        '${item.startTime} - ${item.endTime}',
      ),
      if (item.facilityName != null)
        AppRecordMeta(Icons.location_on_outlined, item.facilityName!),
    ],
    onTap: () => context.push('/doctor/appointments/${item.id}'),
  );
}
