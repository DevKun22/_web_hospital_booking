import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/prescription_dosing.dart';

// Cùng các ca với frontend/lib/__tests__/prescription-dosing.test.ts để web và app luôn tính ra một số.
void main() {
  PrescriptionDosing form({
    String dose = '',
    String frequencyId = '',
    String days = '',
    String perDay = '',
  }) => PrescriptionDosing(
    dose: dose,
    unit: 'viên',
    frequencyId: frequencyId,
    days: days,
    customPerDay: perDay,
  );

  test('số lượng = liều x lần x ngày, làm tròn lên', () {
    expect(form(dose: '1', frequencyId: '2', days: '7').autoQuantity, 14);
    expect(form(dose: '0,5', frequencyId: '3', days: '5').autoQuantity, 8);
    expect(form(dose: '2', frequencyId: 'q8', days: '3').autoQuantity, 18);
    expect(form(dose: '1', frequencyId: 'prn', days: '3').autoQuantity, isNull);
    expect(form(frequencyId: '2', days: '7').autoQuantity, isNull);
    expect(
      form(frequencyId: customFrequency, perDay: '3', days: '4').autoQuantity,
      12,
    );
  });

  test('liều khác đơn vị kho: giữ nguyên liều, không tự nhân ra số lượng', () {
    PrescriptionDosing read(String dosage, String unit) =>
        PrescriptionDosing.parse(
          dosage: dosage,
          frequency: '2 lần/ngày',
          duration: '2 ngày',
          unit: unit,
          fromStock: true,
        );
    final syrup = read('10 ml', 'chai');
    expect([syrup.dose, syrup.unit, syrup.stockUnit], ['10', 'ml', 'chai']);
    expect(syrup.dosageText, '10 ml');
    expect(syrup.unitsDiffer, isTrue);
    expect(syrup.autoQuantity, isNull);
    expect(read('1 gói', 'gói').autoQuantity, 4);
  });

  test('đọc lại chuỗi đã lưu, giữ nguyên giá trị cũ không đọc được', () {
    final saved = PrescriptionDosing.parse(
      dosage: '2 viên',
      frequency: '3 lần/ngày',
      duration: '7 ngày',
      unit: 'viên',
    );
    expect([saved.dose, saved.frequencyId, saved.days], ['2', '3', '7']);
    final old = PrescriptionDosing.parse(
      dosage: 'nửa viên',
      frequency: 'sáng tối',
      duration: 'một tuần',
      unit: 'viên',
    );
    expect(
      [old.dosageText, old.frequencyText, old.durationText],
      ['nửa viên', 'sáng tối', 'một tuần'],
    );
  });

  test('câu người khám thấy giống web', () {
    expect(
      form(dose: '1', frequencyId: '2', days: '7').preview('Uống sau ăn'),
      'Mỗi lần 1 viên, 2 lần/ngày, trong 7 ngày. Uống sau ăn',
    );
  });
}
