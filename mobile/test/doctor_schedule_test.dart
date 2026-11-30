import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_schedule_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_change_request_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_schedule_screen.dart';

class _FakeRepository extends DoctorScheduleRepository {
  _FakeRepository() : super(Dio());

  final locks = <String>[];
  final unlocks = <String>[];
  final submitted = <ScheduleChangeInput>[];
  final cancelled = <String>[];
  List<DoctorSlot> slots = const [
    DoctorSlot(
      id: 's1',
      startTime: '08:00',
      endTime: '08:30',
      status: 'AVAILABLE',
    ),
    DoctorSlot(
      id: 's2',
      startTime: '08:30',
      endTime: '09:00',
      status: 'LOCKED',
      lockReason: 'Họp chuyên môn',
    ),
    DoctorSlot(
      id: 's3',
      startTime: '09:00',
      endTime: '09:30',
      status: 'BOOKED',
      appointmentId: 'a1',
      bookingCode: 'BK1',
    ),
  ];

  @override
  Future<List<DoctorSlot>> slotsOf(String date) async => slots;

  @override
  Future<void> lockSlot(String id, String reason) async {
    locks.add('$id:$reason');
    slots = [
      for (final slot in slots)
        if (slot.id == id)
          DoctorSlot(
            id: id,
            startTime: slot.startTime,
            endTime: slot.endTime,
            status: 'LOCKED',
            lockReason: reason,
          )
        else
          slot,
    ];
  }

  @override
  Future<void> unlockSlot(String id) async => unlocks.add(id);

  @override
  Future<List<DoctorShift>> shifts() async => const [
    DoctorShift(
      id: 'sh1',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '11:30',
      slotDuration: 30,
      isActive: true,
      facilityName: 'Cơ sở chính',
    ),
  ];

  @override
  Future<List<ScheduleChangeRequest>> changeRequests() async => const [
    ScheduleChangeRequest(
      id: 'r1',
      type: ScheduleChangeType.update,
      status: 'PENDING',
      dayOfWeek: 2,
      startTime: '08:00',
      endTime: '11:00',
      slotDuration: 30,
      reason: 'Đổi giờ họp khoa',
    ),
    ScheduleChangeRequest(
      id: 'r2',
      type: ScheduleChangeType.create,
      status: 'REJECTED',
      dayOfWeek: 3,
      startTime: '13:00',
      endTime: '16:00',
      slotDuration: 30,
      reason: 'Thêm ca chiều',
      reviewerNote: 'Trùng lịch phòng khám',
    ),
  ];

  @override
  Future<void> createChangeRequest(ScheduleChangeInput input) async =>
      submitted.add(input);

  @override
  Future<void> cancelChangeRequest(String id) async => cancelled.add(id);
}

class _FakeAuth extends DoctorAuthController {
  @override
  DoctorAuthState build() => const DoctorAuthState(
    status: DoctorAuthStatus.authenticated,
    user: DoctorUser(
      id: 'u1',
      fullName: 'Bác sĩ',
      permissions: {'schedule.view', 'schedule.lock', 'schedule.request'},
    ),
  );
}

Widget _app(_FakeRepository repository, Widget home) => ProviderScope(
  overrides: [
    doctorScheduleRepositoryProvider.overrideWithValue(repository),
    doctorAuthControllerProvider.overrideWith(_FakeAuth.new),
  ],
  child: MaterialApp.router(
    theme: AppTheme.light,
    routerConfig: GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => home),
        GoRoute(
          path: '/doctor/appointments/:id',
          builder: (_, _) => const Text('Chi tiết lịch'),
        ),
        GoRoute(
          path: '/doctor/schedule/request',
          builder: (_, _) => const Text('Biểu mẫu'),
        ),
      ],
    ),
  ),
);

void _bigScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  test('đọc khung giờ, ca và yêu cầu đổi lịch', () {
    final slot = DoctorSlot.fromJson({
      'id': 's',
      'startTime': '08:00',
      'endTime': '08:30',
      'status': 'BOOKED',
      'appointment': {'id': 'a', 'bookingCode': 'BK9'},
    });
    expect(slot.isBooked, isTrue);
    expect(slot.bookingCode, 'BK9');
    expect(weekdayLabel(0), 'Chủ nhật');
    expect(weekdayLabel(1), 'Thứ 2');
    final request = ScheduleChangeRequest.fromJson({
      'id': 'r',
      'type': 'DEACTIVATE_WEEKLY_SCHEDULE',
      'status': 'APPROVED',
      'dayOfWeek': 2,
      'startTime': '08:00',
      'endTime': '11:00',
      'slotDuration': 30,
      'reason': 'x',
    });
    expect(request.type, ScheduleChangeType.deactivate);
    expect(request.statusLabel, 'Đã duyệt');
    expect(request.isPending, isFalse);
  });

  test('yêu cầu ngừng ca gửi kèm mã ca và đánh dấu không hoạt động', () {
    const input = ScheduleChangeInput(
      type: ScheduleChangeType.deactivate,
      scheduleId: 'sh1',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '11:30',
      slotDuration: 30,
      effectiveFrom: '2026-12-10',
      reason: 'Nghỉ phép dài ngày',
    );
    final json = input.toJson();
    expect(json['type'], 'DEACTIVATE_WEEKLY_SCHEDULE');
    expect(json['scheduleId'], 'sh1');
    expect(json['isActive'], isFalse);
    expect(
      const ScheduleChangeInput(
        type: ScheduleChangeType.create,
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '11:00',
        slotDuration: 30,
        effectiveFrom: '2026-12-10',
        reason: 'Thêm ca sáng',
      ).toJson().containsKey('scheduleId'),
      isFalse,
    );
  });

  testWidgets(
    'khung giờ: khóa kèm lý do, mở khóa, mở lịch hẹn của khung đã đặt',
    (tester) async {
      _bigScreen(tester);
      final repository = _FakeRepository();
      await tester.pumpWidget(_app(repository, const DoctorScheduleScreen()));
      await tester.pumpAndSettle();
      expect(find.text('Trống'), findsOneWidget);
      expect(find.text('Họp chuyên môn'), findsOneWidget);
      expect(find.text('Mã BK1'), findsOneWidget);

      await tester.tap(find.text('Khóa'));
      await tester.pumpAndSettle();
      final confirm = find.widgetWithText(FilledButton, 'Khóa');
      expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
      await tester.enterText(
        find.byKey(const Key('reason-field')),
        'Bác sĩ nghỉ phép',
      );
      await tester.pump();
      await tester.tap(confirm);
      await tester.pumpAndSettle();
      expect(repository.locks.single, endsWith(':Bác sĩ nghỉ phép'));

      await tester.tap(find.text('Mở khóa').last);
      await tester.pumpAndSettle();
      expect(repository.unlocks, ['s2']);

      await tester.tap(find.text('Mã BK1'));
      await tester.pumpAndSettle();
      expect(find.text('Chi tiết lịch'), findsOneWidget);
    },
  );

  testWidgets('ca làm việc và yêu cầu đổi: hủy được yêu cầu đang chờ', (
    tester,
  ) async {
    _bigScreen(tester);
    final repository = _FakeRepository();
    await tester.pumpWidget(_app(repository, const DoctorScheduleScreen()));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Ca làm việc'));
    await tester.pumpAndSettle();
    expect(find.text('Thứ 2'), findsOneWidget);
    expect(find.text('Cơ sở chính'), findsOneWidget);
    expect(find.byKey(const Key('doctor-add-shift')), findsOneWidget);

    await tester.tap(find.text('Yêu cầu đổi'));
    await tester.pumpAndSettle();
    expect(find.text('Chờ duyệt'), findsOneWidget);
    expect(find.text('Bị từ chối'), findsOneWidget);
    expect(find.textContaining('Trùng lịch phòng khám'), findsOneWidget);

    await tester.tap(find.text('Hủy yêu cầu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hủy yêu cầu').last);
    await tester.pumpAndSettle();
    expect(repository.cancelled, ['r1']);
  });

  testWidgets('biểu mẫu đề xuất thêm ca cần lý do rồi mới gửi được', (
    tester,
  ) async {
    _bigScreen(tester);
    final repository = _FakeRepository();
    await tester.pumpWidget(
      _app(repository, const DoctorChangeRequestScreen()),
    );
    await tester.pumpAndSettle();
    final send = find.widgetWithText(FilledButton, 'Gửi đề xuất');
    expect(tester.widget<FilledButton>(send).onPressed, isNull);

    await tester.enterText(
      find.byKey(const Key('change-reason')),
      'Mở thêm ca sáng thứ hai',
    );
    await tester.pump();
    expect(tester.widget<FilledButton>(send).onPressed, isNotNull);
    await tester.tap(send);
    await tester.pumpAndSettle();
    final input = repository.submitted.single;
    expect(input.type, ScheduleChangeType.create);
    expect(input.scheduleId, isNull);
    expect(input.startTime, '08:00');
    expect(input.endTime, '11:30');
    expect(input.reason, 'Mở thêm ca sáng thứ hai');
  });

  testWidgets('sửa ca phải chọn ca trước', (tester) async {
    _bigScreen(tester);
    final repository = _FakeRepository();
    await tester.pumpWidget(
      _app(
        repository,
        const DoctorChangeRequestScreen(initialType: ScheduleChangeType.update),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('change-reason')),
      'Đổi giờ bắt đầu sớm hơn',
    );
    await tester.pump();
    final send = find.widgetWithText(FilledButton, 'Gửi đề xuất');
    expect(tester.widget<FilledButton>(send).onPressed, isNull);
    expect(find.text('Chọn ca cần thay đổi.'), findsOneWidget);
  });
}
