import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Việc của bác sĩ trong một ngày (`/dashboard/statistics/doctor-workspace`).
class DoctorWorkspace {
  const DoctorWorkspace({
    required this.today,
    required this.checkedInCount,
    required this.inProgressCount,
    required this.draftRecordCount,
    required this.draftPrescriptionCount,
    required this.slotTotal,
    required this.slotBooked,
    required this.slotLocked,
  });

  factory DoctorWorkspace.fromJson(Map<String, dynamic> json) {
    List<Map<String, dynamic>> list(String key) =>
        decodeJsonList(json[key], (item) => item);
    final slots = list('todaySlots');
    int slotsOf(String status) =>
        slots.where((slot) => jsonString(slot['status']) == status).length;
    return DoctorWorkspace(
      today: [
        for (final item in list('todayAppointments'))
          DoctorAppointment.fromJson(item),
      ],
      checkedInCount: list('checkedInAppointments').length,
      inProgressCount: list('inProgressAppointments').length,
      draftRecordCount: list('draftRecords').length,
      draftPrescriptionCount: list('draftPrescriptions').length,
      slotTotal: slots.length,
      slotBooked: slotsOf('BOOKED'),
      slotLocked: slotsOf('LOCKED'),
    );
  }

  final List<DoctorAppointment> today;
  final int checkedInCount;
  final int inProgressCount;
  final int draftRecordCount;
  final int draftPrescriptionCount;
  final int slotTotal;
  final int slotBooked;
  final int slotLocked;

  /// Số lịch còn phải khám hôm nay (chưa hoàn tất, chưa hủy).
  int get remainingToday => today
      .where(
        (item) => const {
          'PENDING_CONFIRM',
          'CONFIRMED',
          'CHECKED_IN',
          'IN_PROGRESS',
        }.contains(item.status),
      )
      .length;
}
