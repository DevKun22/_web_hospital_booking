import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';

// Cùng bộ ví dụ với backend/test/unit/inputFields.test.ts và frontend/lib/__tests__/person-fields.test.ts.
void main() {
  test('họ tên', () {
    for (final name in [
      'An',
      'Nguyễn Văn An',
      "Y'Moan Ênuôl",
      'Lê Thị Mỹ-Hạnh',
    ]) {
      expect(personNameError(name), isNull, reason: name);
    }
    for (final name in ['', 'A', 'q' * 60, 'An' * 40, '!!! 123', 'Nguyễn 2']) {
      expect(personNameError(name), isNotNull, reason: name);
    }
  });

  test('số điện thoại', () {
    for (final phone in ['0912345678', '+84912345678', '035 123 4567']) {
      expect(phoneError(phone), isNull, reason: phone);
    }
    for (final phone in ['', '0000000000', '01234567890', '091234567']) {
      expect(phoneError(phone), isNotNull, reason: phone);
    }
  });

  test('số CCCD', () {
    for (final id in ['', '079215000001', '001099012345', '096200000001']) {
      expect(citizenIdError(id), isNull, reason: id);
    }
    for (final id in ['0' * 15, '000000000000', '097200000001', '123456789']) {
      expect(citizenIdError(id), isNotNull, reason: id);
    }
  });
}
