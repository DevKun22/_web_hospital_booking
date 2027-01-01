import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Lịch hẹn của bác sĩ (danh sách và chi tiết dashboard dùng chung một dạng; chi tiết có thêm thông tin người khám).
class DoctorAppointment {
  const DoctorAppointment({
    required this.id,
    required this.bookingCode,
    required this.status,
    required this.startTime,
    required this.endTime,
    required this.patientName,
    this.timeGroup = 'UPCOMING',
    this.date,
    this.reason,
    this.packageName,
    this.facilityName,
    this.patientPhone,
    this.patientGender,
    this.patientDateOfBirth,
    this.hasBhyt = false,
    this.allergies,
    this.allergyAlert,
    this.medicalHistory,
    this.familyHistory,
    this.queueNumber,
  });

  factory DoctorAppointment.fromJson(Map<String, dynamic> json) =>
      DoctorAppointment(
        id: jsonString(json['id']),
        bookingCode: jsonString(json['bookingCode']),
        status: jsonString(json['status']),
        startTime: jsonString(json['startTime']),
        endTime: jsonString(json['endTime']),
        patientName: jsonString(json['patientName']),
        timeGroup: jsonString(json['timeGroup']),
        date: jsonDateTime(json['appointmentDate']),
        reason: jsonNullableString(json['reason']),
        packageName: jsonNullableString(jsonMap(json['package'])['name']),
        facilityName: jsonNullableString(jsonMap(json['facility'])['name']),
        patientPhone: jsonNullableString(json['patientPhone']),
        patientGender: jsonNullableString(json['patientGender']),
        patientDateOfBirth: jsonDateTime(json['patientDateOfBirth']),
        hasBhyt: json['hasBHYT'] == true,
        allergies: jsonNullableString(json['allergies']),
        allergyAlert: jsonNullableString(json['allergyAlert']),
        medicalHistory: jsonNullableString(json['medicalHistory']),
        familyHistory: jsonNullableString(json['familyHistory']),
        queueNumber: jsonNullableInt(json['queueNumber']),
      );

  final String id;
  final String bookingCode;
  final String status;
  final String startTime;
  final String endTime;

  /// Số thứ tự trong khung giờ nhận nhiều người.
  final int? queueNumber;

  /// Giờ khám, kèm số thứ tự khi khung giờ nhận nhiều người.
  String get timeLabel => [
    '$startTime - $endTime',
    if (queueNumber != null) 'số $queueNumber',
  ].join(' · ');
  final String patientName;

  /// Nhóm lịch do máy chủ xếp theo giờ khám; app không tự tính lại.
  final String timeGroup;

  /// Ngày khám (chỉ phần ngày có nghĩa), theo giờ Việt Nam.
  final DateTime? date;
  final String? reason;
  final String? packageName;
  final String? facilityName;
  final String? patientPhone;
  final String? patientGender;
  final DateTime? patientDateOfBirth;
  final bool hasBhyt;

  /// Dị ứng, tiền sử: máy chủ ẩn hết khi vai không có quyền xem bệnh án, nên null là "không được xem" hoặc "không có".
  final String? allergies;

  /// Máy chủ chỉ gửi khi người khám khai dị ứng thật (không phải "không có") và vai được xem bệnh án.
  final String? allergyAlert;
  final String? medicalHistory;
  final String? familyHistory;

  String get statusLabel => doctorAppointmentStatusLabel(status);
  DoctorStatusTone get statusTone => doctorAppointmentStatusTone(status);

  bool get hasClinicalInfo =>
      allergies != null || medicalHistory != null || familyHistory != null;

  String? get genderLabel => switch (patientGender) {
    null => null,
    'MALE' => 'Nam',
    'FEMALE' => 'Nữ',
    _ => 'Khác',
  };

  /// Tuổi tròn năm tính tới [day].
  String? ageLabelOn(DateTime day) {
    final born = patientDateOfBirth;
    if (born == null) return null;
    final hadBirthday =
        day.month > born.month ||
        (day.month == born.month && day.day >= born.day);
    final years = day.year - born.year - (hadBirthday ? 0 : 1);
    if (years < 0) return null;
    return years == 0 ? 'Dưới 1 tuổi' : '$years tuổi';
  }

  /// Lịch đã hủy hoặc đã đổi; máy chủ xếp nhóm này xuống cuối ngày.
  bool get isInactive =>
      status == 'RESCHEDULED' || status.startsWith('CANCELLED');

  /// Lịch không còn việc khám.
  bool get isClosed =>
      isInactive || status == 'COMPLETED' || status == 'NO_SHOW';

  /// Các thao tác bác sĩ làm được ở trạng thái hiện tại (còn tùy quyền của vai).
  bool get canStart => status == 'CHECKED_IN';
  bool get canComplete => status == 'IN_PROGRESS';
  bool get canCancel =>
      const {'PENDING_CONFIRM', 'CONFIRMED', 'CHECKED_IN'}.contains(status);
  bool get awaitsCheckIn => status == 'CONFIRMED';

  /// Quá giờ khám mà chưa ghi nhận đến khám hoặc chưa ghi nhận khám xong.
  bool get isOverdue => const {'OVERDUE', 'UNCLOSED'}.contains(timeGroup);

  /// Việc bác sĩ làm tiếp được ngay với lịch này; null khi còn chờ lễ tân hoặc đã đóng.
  String? get nextStep => switch (status) {
    'CHECKED_IN' => 'Bắt đầu khám',
    'IN_PROGRESS' => 'Khám tiếp',
    _ => null,
  };
}

String doctorAppointmentStatusLabel(String status) => switch (status) {
  'PENDING_CONFIRM' => 'Chờ xác nhận',
  'CONFIRMED' => 'Đã xác nhận',
  'CHECKED_IN' => 'Đã tiếp nhận',
  'IN_PROGRESS' => 'Đang khám',
  'COMPLETED' => 'Đã khám xong',
  'NO_SHOW' => 'Không đến khám',
  'RESCHEDULED' => 'Đã đổi lịch',
  'CANCELLED_BY_PATIENT' => 'Người khám đã hủy',
  'CANCELLED_BY_DOCTOR' => 'Bác sĩ đã hủy',
  'CANCELLED_BY_ADMIN' => 'Cơ sở khám đã hủy',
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
