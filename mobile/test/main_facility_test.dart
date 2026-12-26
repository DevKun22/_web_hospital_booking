import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/support/application/main_facility.dart';

void main() {
  test('chọn cơ sở khám chính, bỏ cơ sở chưa có địa chỉ', () {
    final picked = MainFacility.pick([
      {'address': ' ', 'isDefault': true},
      {'address': 'Số 1', 'isDefault': false},
      {'address': 'Số 2', 'isDefault': true, 'mapUrl': 'https://m/2'},
    ]);
    expect(picked?.address, 'Số 2');
    expect(picked?.mapUrl, 'https://m/2');
    expect(
      MainFacility.pick([
        {'address': 'Số 1'},
      ])?.address,
      'Số 1',
    );
    expect(MainFacility.pick(null), isNull);
    expect(MainFacility.pick(const <Object>[]), isNull);
  });
}
