import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Một thông báo nghiệp vụ trong hộp thư của bác sĩ (`/dashboard/inbox`): lịch mới, hủy, người khám đã đến,
/// kết quả duyệt yêu cầu đổi lịch.
class DoctorNotification {
  const DoctorNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.publishedAt,
    required this.isRead,
    this.entityType,
    this.entityId,
  });

  factory DoctorNotification.fromJson(Map<String, dynamic> json) =>
      DoctorNotification(
        id: jsonString(json['id']),
        type: jsonString(json['type']),
        title: jsonText(json['title'], fallback: 'Thông báo mới'),
        body: jsonString(json['body']),
        entityType: jsonNullableString(json['entityType']),
        entityId: jsonNullableString(json['entityId']),
        publishedAt:
            jsonDateTime(json['publishedAt'])?.toLocal() ??
            DateTime.fromMillisecondsSinceEpoch(0),
        isRead: json['isRead'] == true || json['readAt'] != null,
      );

  final String id;
  final String type;
  final String title;
  final String body;
  final String? entityType;
  final String? entityId;
  final DateTime publishedAt;
  final bool isRead;

  DoctorNotification asRead() => DoctorNotification(
    id: id,
    type: type,
    title: title,
    body: body,
    publishedAt: publishedAt,
    isRead: true,
    entityType: entityType,
    entityId: entityId,
  );

  /// Màn đích trong app khi bác sĩ chạm vào thông báo; null thì chỉ đánh dấu đã đọc.
  String? get destination =>
      destinationOf(entityType: entityType, entityId: entityId);

  /// Màn đích theo loại thực thể; dùng chung cho hộp thư và push. Chỉ trả các route nội bộ đã biết.
  static String? destinationOf({String? entityType, String? entityId}) {
    final id = entityId;
    if (id == null || id.trim().isEmpty) return null;
    return switch (entityType?.toUpperCase()) {
      'APPOINTMENT' => '/doctor/appointments/${Uri.encodeComponent(id)}',
      'SCHEDULE_CHANGE_REQUEST' ||
      'SCHEDULE_REQUEST' => '/doctor/schedule/shifts?tab=requests',
      _ => null,
    };
  }
}
