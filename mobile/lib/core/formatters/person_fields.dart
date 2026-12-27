/// Quy tắc nhập thông tin cá nhân, giống máy chủ (backend/src/validations/fields.ts) và web (frontend/lib/person-fields.ts).
/// Mỗi hàm trả câu báo lỗi; null là hợp lệ.
library;

/// Số ký tự tối đa của từng loại ô.
abstract final class FieldLimit {
  static const name = 60;
  static const phone = 12;
  static const address = 300;
  static const hospital = 200;
  static const reason = 500;
  static const allergies = 2000;
  static const clinical = 5000;
  static const title = 200;
  static const note = 1000;
}

const maxItemQuantity = 1000;

final _nameShape = RegExp(r"^\p{L}[\p{L}\p{M} .'’-]*$", unicode: true);
final _repeatedLetter = RegExp(
  r'(\p{L})\1{3,}',
  unicode: true,
  caseSensitive: false,
);
final _mobilePhone = RegExp(r'^(0|\+84)[35789]\d{8}$');
final _citizenId = RegExp(r'^0(?:0[1-9]|[1-8]\d|9[0-6])\d{9}$');
final _separators = RegExp(r'[\s.\-]');

String? personNameError(String? value) {
  final name = (value ?? '').trim().replaceAll(RegExp(r'\s+'), ' ');
  if (name.length < 2) return 'Họ tên cần ít nhất 2 ký tự.';
  if (name.length > FieldLimit.name) {
    return 'Họ tên tối đa ${FieldLimit.name} ký tự.';
  }
  if (!_nameShape.hasMatch(name)) {
    return 'Họ tên chỉ gồm chữ cái, không có số hoặc ký hiệu lạ.';
  }
  return _repeatedLetter.hasMatch(name)
      ? 'Họ tên có một chữ lặp quá nhiều lần. Vui lòng xem lại.'
      : null;
}

String? phoneError(String? value) =>
    _mobilePhone.hasMatch((value ?? '').replaceAll(_separators, ''))
    ? null
    : 'Số điện thoại di động gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.';

/// Số CCCD không bắt buộc: để trống là hợp lệ.
String? citizenIdError(String? value) {
  final digits = (value ?? '').replaceAll(_separators, '');
  return digits.isEmpty || _citizenId.hasMatch(digits)
      ? null
      : 'Số CCCD gồm đúng 12 số, 3 số đầu từ 001 đến 096. Vui lòng xem lại trên thẻ.';
}
