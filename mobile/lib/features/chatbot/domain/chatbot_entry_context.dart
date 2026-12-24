enum ChatbotEntryKind { doctor, department, medicalPackage }

String chatbotLocationForContext({
  required ChatbotEntryKind kind,
  required String displayName,
}) {
  final safeName = _withoutKind(_compact(displayName), kind);
  final prompt = switch (kind) {
    ChatbotEntryKind.doctor =>
      'Tôi muốn tìm hiểu và đặt lịch với bác sĩ $safeName.',
    ChatbotEntryKind.department =>
      'Tôi cần tư vấn lịch khám chuyên khoa $safeName.',
    ChatbotEntryKind.medicalPackage =>
      'Tôi muốn tìm hiểu gói khám $safeName và lịch phù hợp.',
  };
  return Uri(path: '/chatbot', queryParameters: {'prompt': prompt}).toString();
}

/// Tên đã mang sẵn "Gói khám", "Khoa" thì không ghép thêm lần nữa ("gói khám Gói khám tim mạch").
String _withoutKind(String name, ChatbotEntryKind kind) {
  final prefix = switch (kind) {
    ChatbotEntryKind.doctor => RegExp(r'^bác sĩ\s+', caseSensitive: false),
    ChatbotEntryKind.department => RegExp(
      r'^(chuyên\s+)?khoa\s+',
      caseSensitive: false,
    ),
    ChatbotEntryKind.medicalPackage => RegExp(
      r'^gói khám\s+',
      caseSensitive: false,
    ),
  };
  final rest = name.replaceFirst(prefix, '');
  return rest.isEmpty ? name : rest;
}

String _compact(String value) {
  final compacted = value.trim().replaceAll(RegExp(r'\s+'), ' ');
  if (compacted.length <= 120) return compacted;
  return compacted.substring(0, 120).trimRight();
}
