import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/formatters/health_insurance.dart';

void main() {
  test('mã thẻ: nhận ba dạng thật, chặn mã sai như máy chủ và web', () {
    for (final code in ['dn4 010123456789', '0123456789', '079215000001']) {
      expect(insuranceCodeError(code), isNull, reason: code);
    }
    for (final code in [
      'DN6010123456789',
      'DN401012345678',
      '12345678',
      'AA999999',
      'D14010123456789',
    ]) {
      expect(insuranceCodeError(code), insuranceCodeMessage, reason: code);
    }
    expect(insuranceCodeError(' '), contains('nhập mã thẻ'));
  });

  test('chưa đối chiếu thì không nói là được áp dụng', () {
    expect(patientInsuranceText('UNCHECKED', null), isNot(contains('áp dụng')));
    expect(patientInsuranceText('VERIFIED', null), contains('được áp dụng'));
    expect(
      patientInsuranceText('REJECTED', 'Thẻ hết hạn'),
      contains('Thẻ hết hạn'),
    );
  });
}
