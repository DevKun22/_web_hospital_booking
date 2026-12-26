import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/visit_code.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/prescriptions/domain/patient_prescription.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/widgets/prescription_row.dart';
import 'package:qr_flutter/qr_flutter.dart';

PatientPrescription _prescription(String state) =>
    PatientPrescription.fromJson({
      'id': 'p1',
      'prescriptionCode': 'PR-1',
      'status': 'ISSUED',
      'state': state,
      'stateLabel': 'Tình trạng',
      'stateTone': 'TODO',
      'appointment': {
        'id': 'a1',
        'bookingCode': 'BK20261228111111',
        'patientName': 'Người Khám Thử',
        'appointmentDate': '2026-12-28T00:00:00.000Z',
        'startTime': '08:30',
        'endTime': '09:00',
      },
      'doctor': {
        'user': {'fullName': 'Bác Sĩ Thử'},
      },
      'items': <Object>[],
    });

Widget _host(Widget child, {double scale = 1}) => MaterialApp(
  theme: AppTheme.light,
  home: MediaQuery(
    data: MediaQueryData(textScaler: TextScaler.linear(scale)),
    child: Scaffold(body: SingleChildScrollView(child: child)),
  ),
);

PatientAppointment _visit(PatientAppointmentStatus status, DateTime until) =>
    PatientAppointment(
      id: 'a1',
      bookingCode: 'BK20261228111111',
      appointmentDate: '2026-12-28',
      startTime: '08:30',
      endTime: '09:00',
      status: status,
      patientName: 'Người Khám Thử',
      doctorName: 'Bác Sĩ Thử',
      departmentName: 'Khoa tổng quát',
      finalAmount: 0,
      activeUntil: until,
    );

void main() {
  test('lịch chỉ có mã khi còn chờ tới tiếp nhận', () {
    final later = DateTime.now().add(const Duration(days: 1));
    final passed = DateTime.now().subtract(const Duration(days: 1));
    for (final status in PatientAppointmentStatus.values) {
      expect(
        _visit(status, later).needsVisitCode,
        status == PatientAppointmentStatus.pendingConfirm ||
            status == PatientAppointmentStatus.confirmed,
        reason: status.name,
      );
    }
    expect(
      _visit(PatientAppointmentStatus.confirmed, passed).needsVisitCode,
      isFalse,
    );
  });

  testWidgets('đơn chờ nhận có mã nhận thuốc, mở đúng mã lịch', (tester) async {
    await tester.pumpWidget(
      _host(PrescriptionRow(prescription: _prescription('WAITING'))),
    );
    await tester.tap(find.text('Mã nhận thuốc'));
    await tester.pumpAndSettle();

    expect(find.byType(QrImageView), findsOneWidget);
    expect(
      find.bySemanticsLabel('QR mã lịch BK20261228111111'),
      findsOneWidget,
    );
    expect(find.text('Người Khám Thử'), findsOneWidget);
    expect(find.text('Đưa mã này ở quầy thuốc'), findsOneWidget);
    await tester.tap(find.byTooltip('Đóng'));
    await tester.pumpAndSettle();
    expect(find.byType(QrImageView), findsNothing);
  });

  testWidgets('đơn chưa trả tiền, đã nhận hoặc đã hủy không có mã', (
    tester,
  ) async {
    for (final state in ['UNPAID', 'DISPENSED', 'SELF_BUY', 'CANCELLED']) {
      await tester.pumpWidget(
        _host(PrescriptionRow(prescription: _prescription(state))),
      );
      expect(find.byType(VisitCodeButton), findsNothing, reason: state);
    }
  });

  testWidgets('bảng mã không vỡ ở màn nhỏ và chữ lớn', (tester) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _host(
        const VisitCodeButton(
          counter: VisitCounter.cashier,
          bookingCode: 'BK20261228111111',
          patientName: 'Nguyễn Thị Minh Hoàng Phương Thảo',
          appointmentDate: '2026-12-28',
          startTime: '08:30',
        ),
        scale: 1.6,
      ),
    );
    await tester.tap(find.text('Trả tại quầy'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('Đưa mã này ở quầy thu ngân'), findsOneWidget);
  });
}
