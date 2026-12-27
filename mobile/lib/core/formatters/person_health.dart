/// Dị ứng, tiền sử và mức đầy đủ của hồ sơ, cùng quy tắc với web (frontend/lib/person-health.ts).
library;

import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';

/// Phiên bản nội dung đồng ý lưu thông tin sức khỏe, khớp HEALTH_CONSENT_VERSION ở máy chủ.
const currentHealthConsentVersion = '2026-11';

const noHealthIssue = 'Không có';

// Cùng cách hiểu với cảnh báo dị ứng ở máy chủ (backend/src/utils/allergy.ts).
final _none = RegExp(
  r'^(không|khong|ko|không có|khong co|chưa có|chưa ghi nhận|không ghi nhận|không dị ứng|không có dị ứng|không bị dị ứng|none|no|-+)[.\s]*$',
  caseSensitive: false,
  unicode: true,
);

bool declaresNone(String? value) => _none.hasMatch(value?.trim() ?? '');

enum HealthField {
  allergies(
    'allergies',
    'Dị ứng',
    'Dị ứng với gì?',
    'Ghi tên thuốc hoặc thức ăn, và biểu hiện',
    FieldLimit.allergies,
  ),
  medicalHistory(
    'medicalHistory',
    'Tiền sử bệnh',
    'Đã hoặc đang điều trị gì?',
    'Ghi tên bệnh, từ khi nào và thuốc đang dùng',
    FieldLimit.clinical,
  ),
  familyHistory(
    'familyHistory',
    'Tiền sử gia đình',
    'Người nhà từng mắc bệnh gì?',
    'Ghi ai trong nhà và tên bệnh',
    FieldLimit.clinical,
  );

  const HealthField(
    this.apiName,
    this.title,
    this.question,
    this.hint,
    this.maxLength,
  );

  final String apiName;
  final String title;
  final String question;
  final String hint;
  final int maxLength;
}

/// "7 tuổi", "Dưới 1 tuổi"; null khi chưa có ngày sinh.
String? ageLabel(String? dateOfBirth, {DateTime? today}) {
  final born = DateTime.tryParse(dateOfBirth ?? '');
  if (born == null) return null;
  final now = today ?? vietnamToday();
  final hadBirthday =
      now.month > born.month ||
      (now.month == born.month && now.day >= born.day);
  final years = now.year - born.year - (hadBirthday ? 0 : 1);
  return years < 1 ? 'Dưới 1 tuổi' : '$years tuổi';
}
