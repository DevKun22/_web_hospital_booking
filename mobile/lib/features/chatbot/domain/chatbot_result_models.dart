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
  article,
  unknown,
}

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
    this.activeUntil,
    this.tone,
    this.image,
    this.ratingAverage = 0,
    this.ratingCount = 0,
    this.experience = 0,
    this.expertise = const [],
    this.itemCount = 0,
    this.resultTime,
    this.supportsInsurance = false,
    this.doctorCount = 0,
    this.packageCount = 0,
    this.minFee = 0,
    this.category,
    this.publishedAt,
    this.reviewerName,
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
          'article' => ChatbotResultType.article,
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
        activeUntil: jsonDateTime(json['activeUntil']),
        tone: jsonNullableString(json['tone']),
        image: jsonNullableString(json['image'] ?? json['avatar']),
        ratingAverage: jsonNumber(jsonMap(json['rating'])['average']),
        ratingCount: jsonInt(jsonMap(json['rating'])['count']),
        experience: jsonInt(json['experience']),
        expertise: json['expertise'] is List
            ? (json['expertise'] as List).whereType<String>().toList()
            : const [],
        itemCount: jsonInt(json['itemCount']),
        resultTime: jsonNullableString(json['resultTime']),
        supportsInsurance: json['supportsInsurance'] == true,
        doctorCount: jsonInt(json['doctorCount']),
        packageCount: jsonInt(json['packageCount']),
        minFee: jsonNumber(json['minFee']),
        category: jsonNullableString(json['category']),
        publishedAt: jsonNullableString(json['publishedAt']),
        reviewerName: jsonNullableString(json['reviewerName']),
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

  /// Mốc cuối lịch hẹn còn là "sắp tới", do máy chủ tính.
  final DateTime? activeUntil;
  final String? tone;

  /// Thông tin thêm của thẻ bác sĩ, gói khám, chuyên khoa và bài viết; thiếu thì thẻ bỏ dòng đó.
  final String? image;
  final double ratingAverage;
  final int ratingCount;
  final int experience;
  final List<String> expertise;
  final int itemCount;
  final String? resultTime;
  final bool supportsInsurance;
  final int doctorCount;
  final int packageCount;
  final double minFee;
  final String? category;
  final String? publishedAt;
  final String? reviewerName;

  /// Mở trang chi tiết trong app; gói khám và bài viết dùng đường dẫn chữ.
  ChatbotAction? get viewAction {
    final (kind, target) = switch (type) {
      ChatbotResultType.doctor => ('doctor', id),
      ChatbotResultType.department => ('department', id),
      ChatbotResultType.package => ('package', slug ?? ''),
      ChatbotResultType.article => ('article', slug ?? ''),
      _ => ('', ''),
    };
    if (target.isEmpty) return null;
    return ChatbotAction(
      type: 'OPEN_RECORD',
      label: displayName,
      payload: {'kind': kind, 'id': target},
    );
  }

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
    ChatbotResultType.article when slug != null => ChatbotAction(
      type: 'SUMMARIZE_ARTICLE',
      label: 'Tóm tắt bài "${name ?? ''}"',
      payload: {'articleSlug': slug},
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
    this.slotMinutes = 0,
    this.viewAllLabel,
    this.viewAllTab,
    this.viewAllDepartmentId,
  });

  factory ChatbotResultGroup.fromJson(Map<String, dynamic> json) =>
      ChatbotResultGroup(
        type: json['type']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        description: jsonNullableString(json['description']),
        scopeLabel: jsonNullableString(json['scopeLabel']),
        slotMinutes: jsonInt(json['slotMinutes']),
        items: _maps(
          json['items'],
        ).map(ChatbotResultItem.fromJson).toList(growable: false),
        total: jsonInt(json['total']),
        limit: jsonInt(json['limit']),
        viewAllLabel: jsonNullableString(_viewAll(json)?['label']),
        viewAllTab: jsonNullableString(_viewAll(json)?['tab']),
        viewAllDepartmentId: jsonNullableString(
          _viewAll(json)?['departmentId'],
        ),
      );

  static Map<String, dynamic>? _viewAll(Map<String, dynamic> json) =>
      json['viewAll'] is Map<String, dynamic>
      ? json['viewAll'] as Map<String, dynamic>
      : null;

  final String type;
  final String title;
  final String? description;
  final String? scopeLabel;

  /// Độ dài chung của các khung giờ (phút); 0 là không đều nhau, khi đó nút ghi cả giờ kết thúc.
  final int slotMinutes;
  final List<ChatbotResultItem> items;
  final int total;
  final int limit;

  /// Nhãn nút xem đủ và phần cần mở sẵn của màn danh sách, do máy chủ khai báo.
  final String? viewAllLabel;
  final String? viewAllTab;
  final String? viewAllDepartmentId;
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
