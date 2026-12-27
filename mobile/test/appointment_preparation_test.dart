import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointment_preparation_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/data/appointment_preparation_store.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/appointment_guide.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_preparation_card.dart';

const _appointment = PatientAppointment(
  id: 'appointment-1',
  bookingCode: 'HB-1001',
  appointmentDate: '2030-01-02',
  startTime: '09:00',
  endTime: '09:30',
  status: PatientAppointmentStatus.confirmed,
  doctorName: 'BS. Nguyễn Văn An',
  departmentName: 'Tim mạch',
  finalAmount: 250000,
  guide: AppointmentGuide(
    phase: AppointmentPhase.waiting,
    message: 'Còn 2 ngày.',
    preparation: [
      (id: 'a', title: 'Giấy tờ', description: 'CCCD'),
      (id: 'b', title: 'Mã khám', description: 'Mở sẵn'),
      (id: 'c', title: 'Hồ sơ cũ', description: 'Nếu có'),
      (id: 'd', title: 'Đến sớm', description: 'Làm thủ tục'),
    ],
  ),
);

void main() {
  test('mục cần chuẩn bị lấy nguyên từ máy chủ, thiếu thì để trống', () {
    final guide = AppointmentGuide.fromJson({
      'phase': 'WAITING',
      'message': 'Còn 2 ngày.',
      'action': null,
      'progress': {
        'steps': ['Đặt lịch', 'Xác nhận'],
        'current': 1,
      },
      'preparation': [
        {'id': 'a', 'title': 'Giấy tờ', 'description': 'CCCD'},
      ],
    })!;
    expect(guide.preparation.single.title, 'Giấy tờ');
    expect(guide.steps, hasLength(2));
    expect(guide.action, isNull);
    expect(AppointmentGuide.fromJson(null), isNull);
    expect(AppointmentGuide.fromJson({'phase': 'LA'}), isNull);
  });

  test('keeps completed items isolated by patient and appointment', () async {
    final store = MemoryAppointmentPreparationStore();
    await store.write('patient-1:appointment-1', {'identity_document'});

    expect(await store.read('patient-1:appointment-1'), {'identity_document'});
    expect(await store.read('patient-2:appointment-1'), isEmpty);
    expect(await store.read('patient-1:appointment-2'), isEmpty);
  });

  testWidgets('persists checklist progress for the same account and booking', (
    tester,
  ) async {
    final store = MemoryAppointmentPreparationStore();

    Future<void> pumpCard() => tester.pumpWidget(
      ProviderScope(
        overrides: [
          appointmentPreparationStoreProvider.overrideWithValue(store),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: AppointmentPreparationCard(
                userId: 'patient-1',
                appointment: _appointment,
              ),
            ),
          ),
        ),
      ),
    );

    await pumpCard();
    await tester.pumpAndSettle();
    expect(find.text('0/4'), findsOneWidget);

    await tester.tap(find.byType(Checkbox).first);
    await tester.pumpAndSettle();
    expect(find.text('1/4'), findsOneWidget);

    await pumpCard();
    await tester.pumpAndSettle();
    expect(find.text('1/4'), findsOneWidget);
  });
}
