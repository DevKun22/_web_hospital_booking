import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';

import 'package:hospital_booking_mobile/core/network/json_readers.dart';

class BookingPatientDraft {
  const BookingPatientDraft({
    required this.patientName,
    required this.patientPhone,
    required this.patientEmail,
    this.reason,
    this.gender,
    this.dateOfBirth,
    this.cccd,
    this.address,
    this.hasBhyt = false,
    this.healthInsuranceCode,
    this.registeredHospital,
    this.dependentProfileId,
    this.followUpRecordId,
  });

  final String patientName;
  final String patientPhone;

  /// Email là định danh và nơi nhận OTP duy nhất.
  final String patientEmail;
  final String? reason;
  final String? gender;
  final String? dateOfBirth;
  final String? cccd;
  final String? address;
  final bool hasBhyt;
  final String? healthInsuranceCode;
  final String? registeredHospital;
  final String? dependentProfileId;

  /// Hồ sơ có lời hẹn tái khám mà lịch này đặt theo.
  final String? followUpRecordId;

  Map<String, dynamic> toRequestJson(BookingSelection selection) => {
    'dependentProfileId': jsonNullableString(dependentProfileId),
    'followUpRecordId': ?followUpRecordId,
    'packageId': selection.serviceMode == BookingServiceMode.package
        ? selection.packageId
        : null,
    'departmentId': selection.departmentId,
    'doctorId': selection.doctorId,
    'timeSlotId': selection.slotId,
    'patientName': patientName.trim(),
    'patientPhone': patientPhone.trim(),
    'patientEmail': patientEmail.trim().toLowerCase(),
    'reason': jsonNullableString(reason),
    'gender': jsonNullableString(gender),
    'dateOfBirth': jsonNullableString(dateOfBirth),
    'cccd': jsonNullableString(cccd),
    'address': jsonNullableString(address),
    'hasBHYT': hasBhyt,
    'healthInsuranceCode': hasBhyt
        ? jsonNullableString(healthInsuranceCode)
        : null,
    'registeredHospital': hasBhyt
        ? jsonNullableString(registeredHospital)
        : null,
  };
}

/// Kết quả tạo lịch: hoặc chờ OTP ([pending]), hoặc đã xác nhận ngay ([confirmed])
/// khi người dùng đang đăng nhập và đặt cho chính mình.
class BookingCreation {
  const BookingCreation.awaitingOtp(PendingBooking this.pending)
    : confirmed = null;

  const BookingCreation.confirmed(BookedAppointment this.confirmed)
    : pending = null;

  final PendingBooking? pending;
  final BookedAppointment? confirmed;
}

class PendingBooking {
  const PendingBooking({
    required this.appointmentId,
    required this.bookingCode,
    required this.patientPhone,
    required this.expiresIn,
    this.resendAvailableAt,
    this.holdExpiresAt,
    this.holdReleaseToken,
    this.otpDeliveryStatus,
    this.debugOtp,
    this.otpTarget,
  });

  factory PendingBooking.fromJson(Map<String, dynamic> json) => PendingBooking(
    appointmentId: json['appointmentId']?.toString() ?? '',
    bookingCode: json['bookingCode']?.toString() ?? '',
    patientPhone: json['patientPhone']?.toString() ?? '',
    expiresIn: jsonInt(json['expiresIn']),
    // Bản lưu trong máy đã có sẵn thời điểm; phản hồi máy chủ chỉ có số giây phải chờ.
    resendAvailableAt:
        DateTime.tryParse(json['resendAvailableAt']?.toString() ?? '') ??
        DateTime.now().add(
          Duration(seconds: jsonInt(json['resendAfterSeconds'], fallback: 60)),
        ),
    holdExpiresAt: DateTime.tryParse(json['holdExpiresAt']?.toString() ?? ''),
    holdReleaseToken: jsonNullableString(json['holdReleaseToken']),
    otpDeliveryStatus: json['otpDeliveryStatus']?.toString(),
    debugOtp: json['debugOtp']?.toString(),
    otpTarget: json['otpTarget']?.toString(),
  );

  final String appointmentId;
  final String bookingCode;
  final String patientPhone;
  final int expiresIn;

  /// Từ lúc này mới gửi lại được mã; mở lại app vẫn đếm tiếp, không đếm lại từ đầu.
  final DateTime? resendAvailableAt;
  final DateTime? holdExpiresAt;
  final String? holdReleaseToken;
  final String? otpDeliveryStatus;
  final String? debugOtp;

  /// Email nhận mã OTP.
  final String? otpTarget;

  bool get holdExpired =>
      holdExpiresAt != null && !holdExpiresAt!.isAfter(DateTime.now());

  PendingBooking copyWith({
    int? expiresIn,
    DateTime? resendAvailableAt,
    DateTime? holdExpiresAt,
    String? holdReleaseToken,
    String? otpDeliveryStatus,
    String? debugOtp,
    String? otpTarget,
  }) => PendingBooking(
    appointmentId: appointmentId,
    bookingCode: bookingCode,
    patientPhone: patientPhone,
    expiresIn: expiresIn ?? this.expiresIn,
    resendAvailableAt: resendAvailableAt ?? this.resendAvailableAt,
    holdExpiresAt: holdExpiresAt ?? this.holdExpiresAt,
    holdReleaseToken: holdReleaseToken ?? this.holdReleaseToken,
    otpDeliveryStatus: otpDeliveryStatus ?? this.otpDeliveryStatus,
    debugOtp: debugOtp ?? this.debugOtp,
    otpTarget: otpTarget ?? this.otpTarget,
  );

  Map<String, dynamic> toSecureJson() => {
    'appointmentId': appointmentId,
    'bookingCode': bookingCode,
    'patientPhone': patientPhone,
    'expiresIn': expiresIn,
    'resendAvailableAt': resendAvailableAt?.toIso8601String(),
    'holdExpiresAt': holdExpiresAt?.toIso8601String(),
    'holdReleaseToken': holdReleaseToken,
    'otpDeliveryStatus': otpDeliveryStatus,
    'otpTarget': otpTarget,
  };
}

class BookedAppointment {
  const BookedAppointment({
    required this.id,
    required this.bookingCode,
    required this.status,
    required this.patientName,
    required this.patientPhone,
    required this.appointmentDate,
    required this.startTime,
    required this.endTime,
    required this.doctorName,
    required this.departmentName,
    required this.finalAmount,
    this.packageName,
    this.queueNumber,
  });

  factory BookedAppointment.fromJson(Map<String, dynamic> json) {
    final doctor = jsonMap(json['doctor']);
    final doctorUser = jsonMap(doctor['user']);
    final department = jsonMap(json['department']);
    final packageItem = jsonMap(json['package']);
    return BookedAppointment(
      id: json['id']?.toString() ?? '',
      bookingCode: json['bookingCode']?.toString() ?? '',
      status: json['status']?.toString() ?? '',
      patientName: json['patientName']?.toString() ?? '',
      patientPhone: json['patientPhone']?.toString() ?? '',
      appointmentDate: jsonDateOnly(json['appointmentDate']?.toString() ?? ''),
      startTime: json['startTime']?.toString() ?? '',
      endTime: json['endTime']?.toString() ?? '',
      doctorName: formatProfessionalName(
        title: jsonNullableString(doctor['title']),
        fullName: jsonNullableString(doctorUser['fullName']) ?? '',
      ),
      departmentName: department['name']?.toString() ?? '',
      packageName: jsonNullableString(packageItem['name']),
      finalAmount: jsonNumber(json['finalAmount']),
      queueNumber: jsonNullableInt(json['queueNumber']),
    );
  }

  final String id;
  final String bookingCode;
  final String status;
  final String patientName;
  final String patientPhone;
  final String appointmentDate;
  final String startTime;
  final String endTime;
  final String doctorName;
  final String departmentName;
  final String? packageName;
  final double finalAmount;

  /// Số thứ tự trong khung giờ nhận nhiều người.
  final int? queueNumber;
}
