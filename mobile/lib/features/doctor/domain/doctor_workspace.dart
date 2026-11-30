import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Một lịch hẹn của bác sĩ trong danh sách dashboard.
class DoctorAppointment {
  const DoctorAppointment({
    required this.id,
    required this.bookingCode,
    required this.status,
    required this.startTime,
    required this.endTime,
    required this.patientName,
    this.reason,
    this.facilityName,
  });

  factory DoctorAppointment.fromJson(Map<String, dynamic> json) =>
      DoctorAppointment(
        id: jsonString(json['id']),
        bookingCode: jsonString(json['bookingCode']),
        status: jsonString(json['status']),
        startTime: jsonString(json['startTime']),
        endTime: jsonString(json['endTime']),
        patientName: jsonString(json['patientName']),
        reason: jsonNullableString(json['reason']),
        facilityName: jsonNullableString(jsonMap(json['facility'])['name']),
      );

  final String id;
  final String bookingCode;
  final String status;
  final String startTime;
  final String endTime;
  final String patientName;
  final String? reason;
  final String? facilityName;

  String get statusLabel => doctorAppointmentStatusLabel(status);
  DoctorStatusTone get statusTone => doctorAppointmentStatusTone(status);
}

String doctorAppointmentStatusLabel(String status) => switch (status) {
  'PENDING_CONFIRM' => 'Chờ xác nhận',
  'CONFIRMED' => 'Đã xác nhận',
  'CHECKED_IN' => 'Đã đến',
  'IN_PROGRESS' => 'Đang khám',
  'COMPLETED' => 'Hoàn tất',
  'NO_SHOW' => 'Vắng mặt',
  'RESCHEDULED' => 'Đã đổi lịch',
  final value when value.startsWith('CANCELLED') => 'Đã hủy',
  _ => 'Không rõ',
};

/// Mức nhấn của trạng thái lịch hẹn; lớp giao diện đổi sang màu.
enum DoctorStatusTone { success, info, warning, danger }

DoctorStatusTone doctorAppointmentStatusTone(String status) => switch (status) {
  'COMPLETED' || 'CONFIRMED' => DoctorStatusTone.success,
  'IN_PROGRESS' || 'CHECKED_IN' => DoctorStatusTone.info,
  'PENDING_CONFIRM' || 'RESCHEDULED' => DoctorStatusTone.warning,
  _ => DoctorStatusTone.danger,
};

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
