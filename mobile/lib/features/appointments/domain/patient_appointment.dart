import 'package:hospital_booking_mobile/core/state/related_records.dart';
import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';

import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/state/patient_list_page.dart';

enum PatientAppointmentStatus {
  pendingOtp('PENDING_OTP'),
  pendingConfirm('PENDING_CONFIRM'),
  confirmed('CONFIRMED'),
  checkedIn('CHECKED_IN'),
  inProgress('IN_PROGRESS'),
  completed('COMPLETED'),
  rescheduled('RESCHEDULED'),
  cancelledByPatient('CANCELLED_BY_PATIENT'),
  cancelledByDoctor('CANCELLED_BY_DOCTOR'),
  cancelledByAdmin('CANCELLED_BY_ADMIN'),
  noShow('NO_SHOW'),
  unknown('UNKNOWN');

  const PatientAppointmentStatus(this.apiValue);

  factory PatientAppointmentStatus.fromApi(dynamic value) {
    final normalized = value?.toString().toUpperCase();
    return PatientAppointmentStatus.values.firstWhere(
      (status) => status.apiValue == normalized,
      orElse: () => PatientAppointmentStatus.unknown,
    );
  }

  final String apiValue;

  /// Bảng nhãn duy nhất của app cho người khám và Kun; web dùng cùng từ.
  String get label => switch (this) {
    PatientAppointmentStatus.pendingOtp => 'Chờ xác thực OTP',
    PatientAppointmentStatus.pendingConfirm => 'Chờ xác nhận',
    PatientAppointmentStatus.confirmed => 'Đã xác nhận',
    PatientAppointmentStatus.checkedIn => 'Đã tiếp nhận',
    PatientAppointmentStatus.inProgress => 'Đang khám',
    PatientAppointmentStatus.completed => 'Đã khám xong',
    PatientAppointmentStatus.rescheduled => 'Đã đổi lịch',
    PatientAppointmentStatus.cancelledByPatient => 'Bạn đã hủy',
    PatientAppointmentStatus.cancelledByDoctor => 'Bác sĩ đã hủy',
    PatientAppointmentStatus.cancelledByAdmin => 'Cơ sở khám đã hủy',
    PatientAppointmentStatus.noShow => 'Không đến khám',
    PatientAppointmentStatus.unknown => 'Đang cập nhật',
  };

  /// Quá giờ mà chưa được ghi nhận. Mốc [activeUntil] do máy chủ tính một lần cho web, app và Kun;
  /// ở đây chỉ so với giờ hiện tại.
  bool isOverdueAt(DateTime? activeUntil, DateTime now) =>
      !isHistory && activeUntil != null && !now.isBefore(activeUntil);

  /// Nhãn để hiển thị: lịch quá giờ nói đúng tình trạng thay vì "Đã xác nhận".
  String labelAt(DateTime? activeUntil, DateTime now) =>
      !isOverdueAt(activeUntil, now)
      ? label
      : this == PatientAppointmentStatus.checkedIn ||
            this == PatientAppointmentStatus.inProgress
      ? 'Đã đến, chưa ghi nhận khám xong'
      : 'Chưa ghi nhận đến khám';

  String get guidance => switch (this) {
    PatientAppointmentStatus.pendingOtp =>
      'Lịch chưa hoàn tất xác thực OTP và có thể tự hết hạn.',
    PatientAppointmentStatus.pendingConfirm =>
      'Cơ sở khám đang kiểm tra và sẽ xác nhận lịch của bạn.',
    PatientAppointmentStatus.confirmed => 'Vui lòng đến sớm để làm thủ tục.',
    PatientAppointmentStatus.checkedIn =>
      'Bạn đã được tiếp nhận. Vui lòng chờ hướng dẫn tại cơ sở khám.',
    PatientAppointmentStatus.inProgress => 'Buổi khám đang được thực hiện.',
    PatientAppointmentStatus.completed =>
      'Buổi khám đã xong. Kết quả sẽ xuất hiện khi được công bố.',
    PatientAppointmentStatus.rescheduled =>
      'Lịch này đã được đổi sang lịch mới. Xem lịch mới trong danh sách.',
    PatientAppointmentStatus.cancelledByPatient =>
      'Lịch đã được hủy theo yêu cầu của bạn.',
    PatientAppointmentStatus.cancelledByDoctor =>
      'Bác sĩ đã hủy lịch. Vui lòng đặt lịch khác hoặc liên hệ cơ sở khám.',
    PatientAppointmentStatus.cancelledByAdmin =>
      'Cơ sở khám đã hủy lịch. Vui lòng liên hệ để được hỗ trợ.',
    PatientAppointmentStatus.noShow => 'Lịch được ghi nhận là không đến khám.',
    PatientAppointmentStatus.unknown =>
      'Trạng thái đang được đồng bộ từ cơ sở khám.',
  };

  bool get canCancel =>
      this == PatientAppointmentStatus.pendingConfirm ||
      this == PatientAppointmentStatus.confirmed;

  /// Đã hủy hoặc đã thay bằng lịch mới: phần "Đã hủy" trên web và app.
  bool get isCancelled => switch (this) {
    PatientAppointmentStatus.cancelledByPatient ||
    PatientAppointmentStatus.cancelledByDoctor ||
    PatientAppointmentStatus.cancelledByAdmin ||
    PatientAppointmentStatus.rescheduled => true,
    _ => false,
  };

  bool get isHistory => switch (this) {
    PatientAppointmentStatus.completed ||
    PatientAppointmentStatus.cancelledByPatient ||
    PatientAppointmentStatus.cancelledByDoctor ||
    PatientAppointmentStatus.cancelledByAdmin ||
    PatientAppointmentStatus.noShow ||
    // Bản ghi cũ đã được thay bằng lịch mới.
    PatientAppointmentStatus.rescheduled => true,
    _ => false,
  };
}

enum RescheduleAvailability { open, expired, used, none }

class PatientAppointment {
  const PatientAppointment({
    this.related,
    required this.id,
    required this.bookingCode,
    required this.appointmentDate,
    required this.startTime,
    required this.endTime,
    required this.status,
    this.patientName = '',
    required this.doctorName,
    required this.departmentName,
    required this.finalAmount,
    this.doctorId,
    this.doctorAvatar,
    this.specialization,
    this.departmentId,
    this.packageName,
    this.reason,
    this.estimatedPrice = 0,
    this.serviceFee = 0,
    this.hasBhyt = false,
    this.insuranceStatus,
    this.insuranceRejectReason,
    this.bhytDiscount = 0,
    this.confirmedAt,
    this.cancelledAt,
    this.cancelledReason,
    this.completedAt,
    this.createdAt,
    this.dependentProfileId,
    this.activeUntil,
    this.cancelDeadline,
    this.rescheduleRemaining,
    this.rescheduleDeadline,
    this.facilityName,
    this.facilityAddress,
  });

  final RelatedRecords? related;

  factory PatientAppointment.fromJson(Map<String, dynamic> json) {
    final doctor = jsonMap(json['doctor']);
    final doctorUser = jsonMap(doctor['user']);
    final department = jsonMap(json['department']);
    final package = jsonMap(json['package']);
    final facility = jsonMap(json['facility']);
    return PatientAppointment(
      related: RelatedRecords.fromJson(json['related']),
      id: jsonString(json['id']),
      bookingCode: jsonString(json['bookingCode']),
      appointmentDate: jsonDateOnly(jsonString(json['appointmentDate'])),
      startTime: jsonString(json['startTime']),
      endTime: jsonString(json['endTime']),
      status: PatientAppointmentStatus.fromApi(json['status']),
      patientName: jsonString(json['patientName']),
      dependentProfileId: jsonNullableString(json['dependentProfileId']),
      doctorId: jsonNullableString(doctor['id']),
      doctorName: formatProfessionalName(
        title: jsonNullableString(doctor['title']),
        fullName: jsonString(doctorUser['fullName']),
      ),
      doctorAvatar: jsonNullableString(doctorUser['avatar']),
      specialization: jsonNullableString(doctor['specialization']),
      departmentId: jsonNullableString(department['id']),
      departmentName: jsonNullableString(department['name']) ?? '',
      packageName: jsonNullableString(package['name']),
      reason: jsonNullableString(json['reason']),
      estimatedPrice: jsonNumber(json['estimatedPrice']),
      serviceFee: jsonNumber(json['serviceFee']),
      hasBhyt: json['hasBHYT'] == true,
      insuranceStatus: jsonNullableString(json['insuranceStatus']),
      insuranceRejectReason: jsonNullableString(json['insuranceRejectReason']),
      bhytDiscount: jsonNumber(json['bhytDiscount']),
      finalAmount: jsonNumber(json['finalAmount']),
      confirmedAt: jsonDateTime(json['confirmedAt']),
      cancelledAt: jsonDateTime(json['cancelledAt']),
      cancelledReason: jsonNullableString(json['cancelledReason']),
      completedAt: jsonDateTime(json['completedAt']),
      createdAt: jsonDateTime(json['createdAt']),
      activeUntil: jsonDateTime(json['activeUntil']),
      cancelDeadline: jsonDateTime(json['cancelDeadline']),
      rescheduleRemaining: json['reschedule'] is Map
          ? jsonInt(jsonMap(json['reschedule'])['remaining'])
          : null,
      rescheduleDeadline: jsonDateTime(jsonMap(json['reschedule'])['deadline']),
      facilityName: jsonNullableString(facility['name']),
      facilityAddress: jsonNullableString(facility['address']),
    );
  }

  final String id;
  final String bookingCode;
  final String appointmentDate;
  final String startTime;
  final String endTime;
  final PatientAppointmentStatus status;
  final String patientName;
  final String? dependentProfileId;
  final String? doctorId;
  final String doctorName;
  final String? doctorAvatar;
  final String? specialization;
  final String? departmentId;
  final String departmentName;
  final String? packageName;
  final String? reason;
  final double estimatedPrice;
  final double serviceFee;
  final bool hasBhyt;

  /// Kết quả đối chiếu thẻ tại quầy: UNCHECKED, VERIFIED, REJECTED.
  final String? insuranceStatus;
  final String? insuranceRejectReason;
  final double bhytDiscount;
  final double finalAmount;
  final DateTime? confirmedAt;
  final DateTime? cancelledAt;
  final String? cancelledReason;
  final DateTime? completedAt;
  final DateTime? createdAt;

  /// Mốc cuối lịch còn được coi là "sắp tới", do máy chủ tính; null khi lịch đã đóng.
  final DateTime? activeUntil;

  /// Mốc cuối để tự hủy do máy chủ tính theo chính sách khóa hủy; null khi máy chủ cũ chưa trả.
  final DateTime? cancelDeadline;

  /// Người khám tự đổi giờ: số lượt còn lại và hạn đổi do máy chủ tính; null khi lịch không đổi được hoặc đã tắt.
  final int? rescheduleRemaining;
  final DateTime? rescheduleDeadline;

  RescheduleAvailability rescheduleAt(DateTime now) {
    final remaining = rescheduleRemaining;
    final deadline = rescheduleDeadline;
    if (remaining == null || deadline == null || doctorId == null) {
      return RescheduleAvailability.none;
    }
    if (!now.isBefore(deadline)) return RescheduleAvailability.expired;
    return remaining > 0
        ? RescheduleAvailability.open
        : RescheduleAvailability.used;
  }

  /// Nơi khám (thiếu: cơ sở mặc định, chưa có thông tin riêng).
  final String? facilityName;
  final String? facilityAddress;

  bool get canCancel => canCancelAt(DateTime.now());

  bool canCancelAt(DateTime now) {
    if (!status.canCancel) return false;
    // Máy chủ từ chối hủy sau mốc này nên chỉ hiện nút khi còn trước mốc; thiếu mốc thì chỉ biết lịch chưa bắt đầu.
    final deadline = cancelDeadline;
    if (deadline != null) return now.isBefore(deadline);
    final scheduledStart = this.scheduledStart;
    return scheduledStart != null && scheduledStart.isAfter(now);
  }

  bool isOverdueAt(DateTime now) => status.isOverdueAt(activeUntil, now);

  bool get isOverdue => isOverdueAt(DateTime.now());

  bool isHistoryAt(DateTime now) => status.isHistory || isOverdueAt(now);

  bool get isHistory => isHistoryAt(DateTime.now());

  /// Còn chờ tới quầy tiếp nhận thì mới có mã khám; đã tiếp nhận, quá giờ, xong hoặc hủy thì không. Web dùng cùng quy tắc.
  bool get needsVisitCode =>
      !isOverdue &&
      (status == PatientAppointmentStatus.pendingConfirm ||
          status == PatientAppointmentStatus.confirmed);

  String get statusLabel => status.labelAt(activeUntil, DateTime.now());

  String get statusGuidance => related?.recordId != null
      ? 'Kết quả khám đã có trong "Hồ sơ lần khám".'
      : isOverdue
      ? 'Lịch đã qua giờ khám. Nếu bạn đã đến khám, vui lòng liên hệ cơ sở khám để được ghi nhận.'
      : status.guidance;

  DateTime? get scheduledStart => _scheduledDateTime(startTime);

  DateTime? get scheduledEnd => _scheduledDateTime(endTime);

  DateTime? _scheduledDateTime(String time) {
    final date = DateTime.tryParse(appointmentDate);
    final timeParts = time.split(':');
    if (date == null || timeParts.length < 2) return null;
    final hour = int.tryParse(timeParts[0]);
    final minute = int.tryParse(timeParts[1]);
    if (hour == null || minute == null) return null;
    // Giờ khám là giờ Việt Nam; trả về đúng thời điểm đó kể cả khi máy đặt múi giờ khác.
    return DateTime.utc(
      date.year,
      date.month,
      date.day,
      hour,
      minute,
    ).subtract(vietnamUtcOffset).toLocal();
  }

  String get careUnit => packageName ?? departmentName;
  bool get isDependentBooking => dependentProfileId != null;
}

typedef AppointmentPage = PatientListPage<PatientAppointment>;

/// Đánh giá người khám đã gửi cho một lịch.
class AppointmentReview {
  const AppointmentReview({required this.rating, this.comment});

  factory AppointmentReview.fromJson(Map<String, dynamic> json) =>
      AppointmentReview(
        rating: (json['rating'] as num?)?.toDouble() ?? 0,
        comment: jsonNullableString(json['comment']),
      );

  final double rating;
  final String? comment;
}
