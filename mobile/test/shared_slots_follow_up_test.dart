import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/follow_up_offer.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/follow_up_card.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_slot_picker.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_follow_up_fields.dart';

Widget _app(Widget child, {double scale = 1}) => MaterialApp(
  theme: AppTheme.light,
  home: MediaQuery(
    data: MediaQueryData(textScaler: TextScaler.linear(scale)),
    child: Scaffold(
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: child,
      ),
    ),
  ),
);

Map<String, dynamic> _offer({Map<String, dynamic>? appointment}) => {
  'recordId': 'r1',
  'date': '2027-01-20',
  'note': 'Mang theo đơn thuốc',
  'doctor': {'id': 'd1', 'fullName': 'BS. An', 'departmentId': 'k1'},
  'patientName': 'Bé Na',
  'dependentProfileId': 'p1',
  'appointment': appointment,
  'canBook': appointment == null,
};

void main() {
  final shared = BookingSlot.fromJson(const {
    'id': 's1',
    'date': '2027-01-20',
    'startTime': '08:00',
    'endTime': '09:00',
    'capacity': 4,
    'remaining': 2,
    'nextSeat': {'queueNumber': 3, 'startTime': '08:30', 'endTime': '08:45'},
  });
  final single = BookingSlot.fromJson(const {
    'id': 's2',
    'date': '2027-01-20',
    'startTime': '10:00',
    'endTime': '10:30',
  });

  for (final scale in [1.0, 2.0]) {
    testWidgets('khung nhiều người hiện số chỗ và số thứ tự, cỡ chữ $scale', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        _app(
          BookingSlotPicker(
            items: [shared],
            selectedId: 's1',
            onSelected: (_) {},
          ),
          scale: scale,
        ),
      );
      expect(find.text('08:00'), findsOneWidget);
      expect(find.text('Còn 2 chỗ'), findsOneWidget);
      expect(find.text('Mỗi khung 60 phút'), findsOneWidget);
      expect(shared.seatLine, 'Bạn nhận số 3, khám khoảng 08:30');
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('khung một người cùng kiểu ô, không nói còn bao nhiêu chỗ', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        BookingSlotPicker(
          items: [single],
          selectedId: 's2',
          onSelected: (_) {},
        ),
      ),
    );
    expect(find.text('10:00'), findsOneWidget);
    expect(find.textContaining('chỗ'), findsNothing);
    expect(find.text('1 người'), findsOneWidget);
    expect(single.seatLine, 'Khung riêng cho một người');
  });

  test('đặt lịch tái khám điền sẵn đúng người, bác sĩ, ngày', () {
    final offer = FollowUpOffer.fromJson(_offer())!;
    expect(Uri.parse(offer.bookingLocation('2027-01-02')).queryParameters, {
      'departmentId': 'k1',
      'doctorId': 'd1',
      'date': '2027-01-20',
      'browseSlots': '1',
      'followUpRecordId': 'r1',
      'dependentId': 'p1',
    });
    expect(
      Uri.parse(offer.bookingLocation('2027-01-25')).queryParameters['date'],
      '2027-01-25',
    );
    expect(FollowUpOffer.fromJson(null), isNull);
  });

  testWidgets('thẻ hẹn tái khám: chưa đặt thì mời đặt, đã đặt thì mở lịch', (
    tester,
  ) async {
    Future<void> show(Map<String, dynamic> json) => tester.pumpWidget(
      MaterialApp.router(
        theme: AppTheme.light,
        routerConfig: GoRouter(
          routes: [
            GoRoute(
              path: '/',
              builder: (_, _) => Scaffold(
                body: FollowUpCard(offer: FollowUpOffer.fromJson(json)!),
              ),
            ),
            GoRoute(
              path: '/appointments/:id',
              builder: (_, state) => Text('lịch ${state.pathParameters['id']}'),
            ),
          ],
        ),
      ),
    );
    await show(_offer());
    expect(find.text('Hẹn tái khám 20/01/2027'), findsOneWidget);
    expect(find.text('Mang theo đơn thuốc'), findsOneWidget);
    expect(find.text('Đặt lịch tái khám'), findsOneWidget);

    await show(
      _offer(
        appointment: {'id': 'a9', 'date': '2027-01-21', 'startTime': '08:30'},
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Đặt lịch tái khám'), findsNothing);
    await tester.tap(find.text('Xem lịch tái khám 08:30, 21/01/2027'));
    await tester.pumpAndSettle();
    expect(find.text('lịch a9'), findsOneWidget);
  });

  testWidgets('bác sĩ chọn nhanh ngày hẹn, bỏ hẹn thì xóa cả lời dặn', (
    tester,
  ) async {
    final date = TextEditingController();
    final note = TextEditingController();
    addTearDown(date.dispose);
    addTearDown(note.dispose);
    await tester.pumpWidget(
      _app(
        StatefulBuilder(
          builder: (_, setState) => DoctorFollowUpFields(
            visitDate: DateTime.utc(2100),
            date: date,
            note: note,
            onChanged: () => setState(() {}),
          ),
        ),
      ),
    );
    expect(find.byKey(const Key('follow-up-note')), findsNothing);
    await tester.tap(find.byKey(const Key('follow-up-7')));
    await tester.pump();
    expect(date.text, '2100-01-08');
    await tester.enterText(find.byKey(const Key('follow-up-note')), 'Nhịn ăn');
    await tester.tap(find.text('Bỏ hẹn'));
    await tester.pump();
    expect([date.text, note.text], ['', '']);
  });

  test('bác sĩ đọc được mọi người trong khung và hồ sơ lần trước', () {
    final slot = DoctorSlot.fromJson(const {
      'id': 's1',
      'startTime': '08:00',
      'endTime': '09:00',
      'status': 'AVAILABLE',
      'capacity': 4,
      'appointments': [
        {
          'id': 'a1',
          'patientName': 'An',
          'startTime': '08:00',
          'queueNumber': 1,
        },
        {
          'id': 'a2',
          'patientName': 'Bình',
          'startTime': '08:15',
          'queueNumber': 2,
        },
      ],
    });
    expect(slot.isShared, isTrue);
    expect(slot.visits.map((visit) => visit.patientName), ['An', 'Bình']);
    final record = DoctorRecord.fromJson(const {
      'id': 'r2',
      'followUpDate': '2027-02-01T00:00:00.000Z',
      'appointment': {
        'id': 'a3',
        'followUpRecord': {
          'id': 'r1',
          'recordCode': 'MR1',
          'diagnosis': 'Viêm họng',
          'appointment': {'appointmentDate': '2027-01-02T00:00:00.000Z'},
        },
      },
    });
    expect(record.followUpDate, '2027-02-01');
    expect(record.followUpOf?.date, '2027-01-02');
  });
}
