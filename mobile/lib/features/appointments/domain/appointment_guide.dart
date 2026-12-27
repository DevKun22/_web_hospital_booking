import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Lịch đang ở chặng nào, để biết phần nào còn đáng hiện.
enum AppointmentPhase {
  waiting('WAITING'),
  atClinic('AT_CLINIC'),
  done('DONE'),
  overdue('OVERDUE'),
  closed('CLOSED');

  const AppointmentPhase(this.apiValue);

  final String apiValue;
}

/// Một mục cần chuẩn bị trước buổi khám.
typedef AppointmentPreparationItem = ({
  String id,
  String title,
  String description,
});

/// Nút chính của trạng thái đang xem.
typedef AppointmentGuideAction = ({
  String kind,
  String label,
  String? targetId,
});

/// Màn chi tiết nói gì ở từng trạng thái: lời nhắc, nút chính, tiến trình và việc cần chuẩn bị.
/// Máy chủ soạn một lần cho cả web và app; ở đây chỉ trình bày lại.
class AppointmentGuide {
  const AppointmentGuide({
    required this.phase,
    required this.message,
    this.action,
    this.steps = const [],
    this.currentStep = 0,
    this.preparation = const [],
  });

  static AppointmentGuide? fromJson(Object? value) {
    if (value is! Map) return null;
    final json = jsonMap(value);
    final phase = AppointmentPhase.values
        .where((item) => item.apiValue == json['phase'])
        .firstOrNull;
    if (phase == null) return null;
    final action = jsonMap(json['action']);
    final progress = jsonMap(json['progress']);
    List<Object?> list(Object? raw) => raw is List ? raw : const [];
    return AppointmentGuide(
      phase: phase,
      message: jsonText(json['message']),
      action: action.isEmpty
          ? null
          : (
              kind: jsonText(action['kind']),
              label: jsonText(action['label']),
              targetId: jsonNullableString(action['targetId']),
            ),
      steps: list(progress['steps']).whereType<String>().toList(),
      currentStep: jsonInt(progress['current']),
      preparation: [
        for (final item in list(json['preparation']).whereType<Map>())
          (
            id: jsonText(item['id']),
            title: jsonText(item['title']),
            description: jsonText(item['description']),
          ),
      ],
    );
  }

  final AppointmentPhase phase;
  final String message;
  final AppointmentGuideAction? action;
  final List<String> steps;
  final int currentStep;
  final List<AppointmentPreparationItem> preparation;
}
