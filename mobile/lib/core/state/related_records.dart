import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Việc người khám còn phải làm sau lần khám; chữ do máy chủ soạn sẵn để web và app nói giống nhau.
class VisitTodo {
  const VisitTodo({
    required this.title,
    required this.detail,
    required this.hint,
    required this.targetKind,
    required this.targetId,
  });

  static VisitTodo? fromJson(Map<String, dynamic> json) {
    final target = jsonMap(json['target']);
    final kind = jsonText(target['kind']);
    final id = jsonText(target['id']);
    if ((kind != 'invoice' && kind != 'prescription') || id.isEmpty) {
      return null;
    }
    return VisitTodo(
      title: jsonText(json['title']),
      detail: jsonText(json['detail']),
      hint: jsonText(json['hint']),
      targetKind: kind,
      targetId: id,
    );
  }

  final String title;
  final String detail;
  final String hint;
  final String targetKind;
  final String targetId;

  String get location => targetKind == 'invoice'
      ? '/invoices/$targetId'
      : '/prescriptions/$targetId';
}

/// Một hồ sơ của lần khám kèm tình trạng. [id] trống khi có nhiều đơn thuốc: mở danh sách đơn của lần khám.
class VisitLink {
  const VisitLink({
    required this.kind,
    required this.label,
    required this.note,
    this.id,
  });

  factory VisitLink.fromJson(Map<String, dynamic> json) => VisitLink(
    kind: jsonText(json['kind']),
    id: jsonNullableString(json['id']),
    label: jsonText(json['label']),
    note: jsonText(json['note']),
  );

  final String kind;
  final String? id;
  final String label;
  final String note;
}

/// Lịch khám, kết quả, đơn thuốc và hóa đơn của cùng một lần khám; máy chủ chỉ gửi ở màn chi tiết.
class RelatedRecords {
  const RelatedRecords({
    required this.appointmentId,
    this.invoiceId,
    this.recordId,
    this.todos = const [],
    this.links = const [],
  });

  static RelatedRecords? fromJson(Object? json) {
    if (json is! Map) return null;
    final appointmentId = json['appointmentId'];
    if (appointmentId is! String) return null;
    List<Map<String, dynamic>> maps(Object? value) => value is List
        ? value.whereType<Map>().map(Map<String, dynamic>.from).toList()
        : const [];
    return RelatedRecords(
      appointmentId: appointmentId,
      invoiceId: json['invoiceId'] as String?,
      recordId: json['recordId'] as String?,
      todos: maps(
        json['todos'],
      ).map(VisitTodo.fromJson).nonNulls.toList(growable: false),
      links: maps(
        json['links'],
      ).map(VisitLink.fromJson).toList(growable: false),
    );
  }

  final String appointmentId;
  final String? invoiceId;
  final String? recordId;
  final List<VisitTodo> todos;
  final List<VisitLink> links;
}
