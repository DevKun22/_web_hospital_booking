import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Tên thứ theo mã của máy chủ (0 là Chủ nhật).
String weekdayLabel(int dayOfWeek) => switch (dayOfWeek) {
  0 => 'Chủ nhật',
  >= 1 && <= 6 => 'Thứ ${dayOfWeek + 1}',
  _ => 'Không rõ',
};

/// Một khung giờ khám cụ thể trong ngày: trống, đã có lịch, hoặc bị khóa kèm lý do.
class DoctorSlot {
  const DoctorSlot({
    required this.id,
    required this.startTime,
    required this.endTime,
    required this.status,
    this.lockReason,
    this.appointmentId,
    this.bookingCode,
  });

  factory DoctorSlot.fromJson(Map<String, dynamic> json) {
    final appointment = jsonMap(json['appointment']);
    return DoctorSlot(
      id: jsonString(json['id']),
      startTime: jsonString(json['startTime']),
      endTime: jsonString(json['endTime']),
      status: jsonString(json['status']),
      lockReason: jsonNullableString(json['lockReason']),
      appointmentId: jsonNullableString(appointment['id']),
      bookingCode: jsonNullableString(appointment['bookingCode']),
    );
  }

  final String id;
  final String startTime;
  final String endTime;
  final String status;
  final String? lockReason;
  final String? appointmentId;
  final String? bookingCode;

  bool get isAvailable => status == 'AVAILABLE';
  bool get isLocked => status == 'LOCKED';
  bool get isBooked => status == 'BOOKED';
}

/// Ca làm việc lặp lại theo tuần.
class DoctorShift {
  const DoctorShift({
    required this.id,
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    required this.slotDuration,
    required this.isActive,
    this.facilityName,
  });

  factory DoctorShift.fromJson(Map<String, dynamic> json) => DoctorShift(
    id: jsonString(json['id']),
    dayOfWeek: jsonInt(json['dayOfWeek']),
    startTime: jsonString(json['startTime']),
    endTime: jsonString(json['endTime']),
    slotDuration: jsonInt(json['slotDuration'], fallback: 30),
    isActive: json['isActive'] != false,
    facilityName: jsonNullableString(jsonMap(json['facility'])['name']),
  );

  final String id;
  final int dayOfWeek;
  final String startTime;
  final String endTime;
  final int slotDuration;
  final bool isActive;
  final String? facilityName;

  String get label =>
      '${weekdayLabel(dayOfWeek)}, $startTime - $endTime ($slotDuration phút/ca)';
}

enum ScheduleChangeType {
  create('CREATE_WEEKLY_SCHEDULE', 'Thêm ca'),
  update('UPDATE_WEEKLY_SCHEDULE', 'Sửa ca'),
  deactivate('DEACTIVATE_WEEKLY_SCHEDULE', 'Ngừng ca');

  const ScheduleChangeType(this.code, this.label);

  final String code;
  final String label;

  static ScheduleChangeType parse(String code) => values.firstWhere(
    (type) => type.code == code,
    orElse: () => ScheduleChangeType.update,
  );
}

/// Yêu cầu đổi lịch làm việc đã gửi quản trị duyệt.
class ScheduleChangeRequest {
  const ScheduleChangeRequest({
    required this.id,
    required this.type,
    required this.status,
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    required this.slotDuration,
    required this.reason,
    this.effectiveFrom,
    this.reviewerNote,
  });

  factory ScheduleChangeRequest.fromJson(Map<String, dynamic> json) =>
      ScheduleChangeRequest(
        id: jsonString(json['id']),
        type: ScheduleChangeType.parse(jsonString(json['type'])),
        status: jsonString(json['status']),
        dayOfWeek: jsonInt(json['dayOfWeek']),
        startTime: jsonString(json['startTime']),
        endTime: jsonString(json['endTime']),
        slotDuration: jsonInt(json['slotDuration'], fallback: 30),
        reason: jsonString(json['reason']),
        effectiveFrom: jsonDateTime(json['effectiveFrom']),
        reviewerNote: jsonNullableString(json['reviewerNote']),
      );

  final String id;
  final ScheduleChangeType type;
  final String status;
  final int dayOfWeek;
  final String startTime;
  final String endTime;
  final int slotDuration;
  final String reason;
  final DateTime? effectiveFrom;
  final String? reviewerNote;

  bool get isPending => status == 'PENDING';

  String get statusLabel => switch (status) {
    'PENDING' => 'Chờ duyệt',
    'APPROVED' => 'Đã duyệt',
    'REJECTED' => 'Bị từ chối',
    'CANCELLED' => 'Đã hủy',
    _ => 'Không rõ',
  };

  String get summary =>
      '${type.label}: ${weekdayLabel(dayOfWeek)}, $startTime - $endTime';
}

/// Dữ liệu một yêu cầu đổi lịch bác sĩ nhập trong biểu mẫu.
class ScheduleChangeInput {
  const ScheduleChangeInput({
    required this.type,
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    required this.slotDuration,
    required this.effectiveFrom,
    required this.reason,
    this.scheduleId,
  });

  final ScheduleChangeType type;
  final String? scheduleId;
  final int dayOfWeek;
  final String startTime;
  final String endTime;
  final int slotDuration;

  /// Ngày áp dụng dạng yyyy-MM-dd.
  final String effectiveFrom;
  final String reason;

  Map<String, dynamic> toJson() => {
    'type': type.code,
    'scheduleId': ?scheduleId,
    'dayOfWeek': dayOfWeek,
    'startTime': startTime,
    'endTime': endTime,
    'slotDuration': slotDuration,
    'isActive': type != ScheduleChangeType.deactivate,
    'effectiveFrom': effectiveFrom,
    'reason': reason,
  };
}
