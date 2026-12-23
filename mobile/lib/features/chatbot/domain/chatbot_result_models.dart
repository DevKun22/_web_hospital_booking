import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';

enum ChatbotResultType {
  department,
  package,
  doctor,
  slot,
  appointment,
  record,
  unknown,
}

/// Trạng thái lịch hẹn hiển thị trong thẻ của Kun.
const chatbotAppointmentStatusLabels = {
  'PENDING_OTP': 'Chờ xác thực OTP',
  'PENDING_CONFIRM': 'Chờ xác nhận',
  'CONFIRMED': 'Đã xác nhận',
  'CHECKED_IN': 'Đã tiếp đón',
  'IN_PROGRESS': 'Đang khám',
  'COMPLETED': 'Đã khám xong',
  'RESCHEDULED': 'Đã dời lịch',
  'CANCELLED_BY_PATIENT': 'Quý khách đã hủy',
  'CANCELLED_BY_DOCTOR': 'Bác sĩ đã hủy',
  'CANCELLED_BY_ADMIN': 'Cơ sở đã hủy',
  'NO_SHOW': 'Không đến khám',
};

class ChatbotResultItem {
  const ChatbotResultItem({
    required this.type,
    required this.id,
    this.name,
    this.slug,
    this.description,
    this.departmentId,
    this.departmentName,
    this.summary,
    this.finalPrice = 0,
    this.fullName,
    this.title,
    this.specialization,
    this.consultationFee = 0,
    this.doctorId,
    this.doctorName,
    this.date,
    this.startTime,
    this.endTime,
    this.bookingCode,
    this.status,
    this.canCancel = false,
    this.kind,
    this.subtitle,
    this.statusLabel,
    this.tone,
  });

  factory ChatbotResultItem.fromJson(Map<String, dynamic> json) =>
      ChatbotResultItem(
        type: switch (json['type']?.toString()) {
          'department' => ChatbotResultType.department,
          'package' => ChatbotResultType.package,
          'doctor' => ChatbotResultType.doctor,
          'slot' => ChatbotResultType.slot,
          'appointment' => ChatbotResultType.appointment,
          'record' => ChatbotResultType.record,
          _ => ChatbotResultType.unknown,
        },
        id: json['id']?.toString() ?? '',
        name: jsonNullableString(json['name']),
        slug: jsonNullableString(json['slug']),
        description: jsonNullableString(json['description']),
        departmentId: jsonNullableString(json['departmentId']),
        departmentName: jsonNullableString(json['departmentName']),
        summary: jsonNullableString(json['summary']),
        finalPrice: jsonNumber(json['finalPrice']),
        fullName: jsonNullableString(json['fullName']),
        title: jsonNullableString(json['title']),
        specialization: jsonNullableString(json['specialization']),
        consultationFee: jsonNumber(json['consultationFee']),
        doctorId: jsonNullableString(json['doctorId']),
        doctorName: jsonNullableString(json['doctorName']),
        date: jsonNullableString(json['date']),
        startTime: jsonNullableString(json['startTime']),
        endTime: jsonNullableString(json['endTime']),
        bookingCode: jsonNullableString(json['bookingCode']),
        status: jsonNullableString(json['status']),
        canCancel: json['canCancel'] == true,
        kind: jsonNullableString(json['kind']),
        subtitle: jsonNullableString(json['subtitle']),
        statusLabel: jsonNullableString(json['statusLabel']),
        tone: jsonNullableString(json['tone']),
      );

  final ChatbotResultType type;
  final String id;
  final String? name;
  final String? slug;
  final String? description;
  final String? departmentId;
  final String? departmentName;
  final String? summary;
  final double finalPrice;
  final String? fullName;
  final String? title;
  final String? specialization;
  final double consultationFee;
  final String? doctorId;
  final String? doctorName;
  final String? date;
  final String? startTime;
  final String? endTime;

  /// Chỉ có ở thẻ lịch hẹn của chính người dùng.
  final String? bookingCode;
  final String? status;
  final bool canCancel;

  /// Thẻ một mục trong tài khoản: loại (hóa đơn, đơn thuốc...) và dòng phụ.
  final String? kind;
  final String? subtitle;

  /// Nhãn trạng thái và nhóm màu do máy chủ khai báo: TODO, UPCOMING, DONE, CANCELLED.
  final String? statusLabel;
  final String? tone;

  String get displayName => switch (type) {
    ChatbotResultType.doctor => formatProfessionalName(
      title: title,
      fullName: fullName ?? '',
    ),
    ChatbotResultType.slot =>
      doctorName == null
          ? 'Bác sĩ phù hợp'
          : normalizeProfessionalName(doctorName!),
    ChatbotResultType.appointment => bookingCode ?? 'Lịch hẹn',
    ChatbotResultType.record => title ?? '',
    _ => name ?? '',
  };

  ChatbotAction? get action => switch (type) {
    ChatbotResultType.record when id.isNotEmpty && kind != null =>
      ChatbotAction(
        type: 'OPEN_RECORD',
        label: title ?? 'Mở',
        payload: {'kind': kind, 'id': id},
      ),
    // Thẻ lịch hẹn mở thẳng chi tiết lịch trong app (không gửi vòng qua máy chủ).
    ChatbotResultType.appointment when id.isNotEmpty => ChatbotAction(
      type: 'VIEW_APPOINTMENT',
      label: bookingCode ?? 'Xem lịch hẹn',
      payload: {'appointmentId': id},
    ),
    ChatbotResultType.department when id.isNotEmpty => ChatbotAction(
      type: 'VIEW_DEPARTMENT',
      label: name ?? 'Xem chuyên khoa',
      payload: {'departmentId': id, if (slug != null) 'departmentSlug': slug},
    ),
    ChatbotResultType.package when id.isNotEmpty => ChatbotAction(
      type: 'VIEW_PACKAGE',
      label: name ?? 'Xem gói khám',
      payload: {
        'packageId': id,
        if (slug != null) 'packageSlug': slug,
        if (departmentId != null) 'departmentId': departmentId,
      },
    ),
    ChatbotResultType.doctor when id.isNotEmpty => ChatbotAction(
      type: 'VIEW_DOCTOR',
      label: displayName,
      payload: {
        'doctorId': id,
        if (departmentId != null) 'departmentId': departmentId,
      },
    ),
    ChatbotResultType.slot
        when id.isNotEmpty && doctorId != null && date != null =>
      ChatbotAction(
        type: 'VIEW_AVAILABLE_SLOTS',
        label: '${_formatDate(date!)} ${startTime ?? ''}-${endTime ?? ''}',
        payload: {'doctorId': doctorId, 'date': date, 'timeSlotId': id},
      ),
    _ => null,
  };
}

class ChatbotResultGroup {
  const ChatbotResultGroup({
    required this.type,
    required this.title,
    required this.items,
    required this.total,
    required this.limit,
    this.description,
    this.scopeLabel,
  });

  factory ChatbotResultGroup.fromJson(Map<String, dynamic> json) =>
      ChatbotResultGroup(
        type: json['type']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        description: jsonNullableString(json['description']),
        scopeLabel: jsonNullableString(json['scopeLabel']),
        items: _maps(
          json['items'],
        ).map(ChatbotResultItem.fromJson).toList(growable: false),
        total: jsonInt(json['total']),
        limit: jsonInt(json['limit']),
      );

  final String type;
  final String title;
  final String? description;
  final String? scopeLabel;
  final List<ChatbotResultItem> items;
  final int total;
  final int limit;
}

String _formatDate(String value) {
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  return match == null
      ? value
      : '${match.group(3)}/${match.group(2)}/${match.group(1)}';
}

List<Map<String, dynamic>> _maps(dynamic value) => value is List
    ? value
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList(growable: false)
    : const [];
