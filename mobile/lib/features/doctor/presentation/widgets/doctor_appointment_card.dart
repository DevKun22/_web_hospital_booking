import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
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

/// Thẻ một lịch khám ở danh sách; dải cuối ghi việc làm tiếp được, chạm mở ca khám.
class DoctorAppointmentCard extends StatelessWidget {
  const DoctorAppointmentCard({required this.item, super.key});

  final DoctorAppointment item;

  @override
  Widget build(BuildContext context) {
    final next = item.nextStep;
    return AppRecordCard(
      title: item.patientName,
      code: '${item.startTime} - ${item.endTime}',
      badge: DoctorStatusBadge(item: item),
      subtitles: [
        if (item.isOverdue)
          item.status == 'IN_PROGRESS' || item.status == 'CHECKED_IN'
              ? 'Đã qua ngày khám, chưa ghi nhận khám xong'
              : 'Đã quá giờ, chưa ghi nhận đến khám'
        else if (item.awaitsCheckIn)
          'Chưa đến',
        ?item.reason,
      ],
      footer: next == null
          ? null
          : AppRecordFooter(icon: Icons.play_arrow_outlined, label: next),
      onTap: () => context.push('/doctor/appointments/${item.id}'),
    );
  }
}
