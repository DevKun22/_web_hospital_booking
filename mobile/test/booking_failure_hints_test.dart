import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_failure_hints.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_patient_sections.dart';

ApiException _conflict(String? code) => ApiException(
  kind: ApiErrorKind.conflict,
  statusCode: 409,
  code: code,
  message: 'x',
);

void main() {
  test('gợi ý xử lý theo mã lỗi gửi đặt lịch', () {
    final duplicate = BookingFailureHints.forCode('DUPLICATE_SAME_DAY');
    expect(duplicate.reschedule, isTrue);
    expect(duplicate.appointments, isTrue);
    final limit = BookingFailureHints.forCode('ACTIVE_LIMIT');
    expect(limit.reschedule, isFalse);
    expect(limit.appointments, isTrue);
    expect(BookingFailureHints.forCode('SLOT_UNAVAILABLE').reschedule, isTrue);
    expect(BookingFailureHints.forCode('MA_LA').any, isFalse);
    expect(BookingFailureHints.forCode(null).any, isFalse);
  });

  test('giờ vừa bị đặt nhận cả mã mới và 409 không mã của máy chủ cũ', () {
    expect(isSlotTakenError(_conflict('SLOT_UNAVAILABLE')), isTrue);
    expect(isSlotTakenError(_conflict(null)), isTrue);
    expect(isSlotTakenError(_conflict('REQUEST_FAILED')), isTrue);
    expect(isSlotTakenError(_conflict('DUPLICATE_SAME_DAY')), isFalse);
    expect(isSlotTakenError(null), isFalse);
  });
}
