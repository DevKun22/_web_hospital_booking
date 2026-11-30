import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_notifications_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';

class _Repository extends DoctorNotificationsRepository {
  _Repository() : super(Dio());

  @override
  Future<int> unreadCount() async => 3;
}

DoctorAppointment _appointment(String status, DateTime? date) =>
    DoctorAppointment(
      id: 'a',
      bookingCode: 'BK1',
      status: status,
      startTime: '08:00',
      endTime: '08:30',
      patientName: 'Người khám',
      date: date,
    );

void main() {
  test('tiêu đề nhóm ngày: hôm nay, ngày mai, hôm qua, thứ và ngày', () {
    final now = DateTime.utc(2026, 12, 1, 3);
    expect(formatDayHeading(DateTime.utc(2026, 12, 1), now: now), 'Hôm nay');
    expect(formatDayHeading(DateTime.utc(2026, 12, 2), now: now), 'Ngày mai');
    expect(formatDayHeading(DateTime.utc(2026, 11, 30), now: now), 'Hôm qua');
    expect(
      formatDayHeading(DateTime.utc(2026, 12, 5), now: now),
      'Thứ bảy, 5/12',
    );
    expect(formatWeekdayDate(DateTime.utc(2026, 12, 1)), 'Thứ ba, 1/12');
  });

  test('lịch quá hạn: đã qua ngày mà chưa hoàn tất hoặc hủy', () {
    final today = DateTime.utc(2026, 12, 1);
    final past = DateTime.utc(2026, 11, 30);
    expect(_appointment('CONFIRMED', past).isOverdue(today), isTrue);
    expect(_appointment('IN_PROGRESS', past).isOverdue(today), isTrue);
    expect(_appointment('COMPLETED', past).isOverdue(today), isFalse);
    expect(_appointment('CANCELLED', past).isOverdue(today), isFalse);
    expect(_appointment('CONFIRMED', today).isOverdue(today), isFalse);
    expect(_appointment('CONFIRMED', null).isOverdue(today), isFalse);
  });

  testWidgets('chuông thông báo hiện số chưa đọc và mở hộp thư', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          doctorNotificationsRepositoryProvider.overrideWithValue(
            _Repository(),
          ),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light,
          routerConfig: GoRouter(
            routes: [
              GoRoute(
                path: '/',
                builder: (_, _) => Scaffold(
                  appBar: AppBar(actions: const [DoctorBellAction()]),
                ),
              ),
              GoRoute(
                path: '/doctor/notifications',
                builder: (_, _) => const Text('Hộp thư'),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('3'), findsOneWidget);
    await tester.tap(find.byKey(const Key('doctor-bell')));
    await tester.pumpAndSettle();
    expect(find.text('Hộp thư'), findsOneWidget);
  });
}
