import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_appointments_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';

DoctorAppointment _appointment(String status, {String id = 'a1'}) =>
    DoctorAppointment(
      id: id,
      bookingCode: 'BK$id',
      status: status,
      startTime: '08:00',
      endTime: '08:30',
      patientName: 'Nguyễn Văn An',
      date: DateTime.utc(2026, 11, 20),
      reason: 'Đau đầu',
      patientPhone: '0912345678',
      patientGender: 'MALE',
      hasBhyt: true,
      allergies: 'Penicillin',
    );

class _FakeRepository extends DoctorAppointmentsRepository {
  _FakeRepository() : super(Dio());

  final views = <DoctorAppointmentView>[];
  final searches = <String?>[];
  final transitions = <String>[];
  String status = 'CHECKED_IN';

  @override
  Future<CatalogPage<DoctorAppointment>> fetchPage({
    required DoctorAppointmentView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    views.add(view);
    searches.add(search);
    return CatalogPage(
      items: [_appointment(status)],
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    );
  }

  @override
  Future<DoctorAppointment> getById(String id) async => _appointment(status);

  @override
  Future<DoctorAppointment> start(String id) async {
    transitions.add('start');
    status = 'IN_PROGRESS';
    return _appointment(status);
  }

  bool stockShort = false;

  @override
  Future<DoctorAppointment> complete(
    String id, {
    bool acknowledgeShortage = false,
  }) async {
    if (stockShort && !acknowledgeShortage) {
      throw const ApiException(
        kind: ApiErrorKind.conflict,
        code: 'STOCK_SHORT_ACK_REQUIRED',
        message: 'Kho không đủ thuốc cho 1 dòng.',
      );
    }
    transitions.add('complete${acknowledgeShortage ? ':ack' : ''}');
    status = 'COMPLETED';
    return _appointment(status);
  }

  @override
  Future<DoctorAppointment> cancel(String id, String reason) async {
    transitions.add('cancel:$reason');
    status = 'CANCELLED_BY_DOCTOR';
    return _appointment(status);
  }
}

class _FakeAuth extends DoctorAuthController {
  _FakeAuth(this._permissions);

  final Set<String> _permissions;

  @override
  DoctorAuthState build() => DoctorAuthState(
    status: DoctorAuthStatus.authenticated,
    user: DoctorUser(id: 'u1', fullName: 'Bác sĩ', permissions: _permissions),
  );
}

Widget _app(
  _FakeRepository repository,
  Widget home, {
  Set<String> permissions = const {
    'appointment.view',
    'appointment.exam_start',
    'appointment.exam_finish',
    'appointment.cancel',
  },
}) => ProviderScope(
  overrides: [
    doctorAppointmentsRepositoryProvider.overrideWithValue(repository),
    doctorRecordOfAppointmentProvider.overrideWith((ref, key) async => null),
    doctorWorkspaceProvider.overrideWith(
      (ref) async => DoctorWorkspace(
        today: [_appointment(repository.status)],
        overdueCount: 2,
        draftRecordCount: 27,
        unfinishedCount: 2,
      ),
    ),
    doctorAuthControllerProvider.overrideWith(() => _FakeAuth(permissions)),
  ],
  child: MaterialApp.router(
    theme: AppTheme.light,
    routerConfig: GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => home),
        GoRoute(
          path: '/doctor/appointments/:id',
          builder: (_, state) => DoctorAppointmentDetailScreen(
            appointmentId: state.pathParameters['id']!,
          ),
        ),
      ],
    ),
  ),
);

void main() {
  testWidgets('thẻ lịch khám rộng hết màn, đủ thông tin người khám', (
    tester,
  ) async {
    Future<void> show(List<DoctorAppointment> items) => tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: ListView(
            children: [
              for (final item in items)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [DoctorAppointmentCard(item: item)],
                ),
            ],
          ),
        ),
      ),
    );
    DoctorAppointment visit(String status) => DoctorAppointment.fromJson({
      'id': status,
      'status': status,
      'startTime': '10:00',
      'endTime': '10:30',
      'patientName': 'An',
      'patientGender': 'FEMALE',
      'patientDateOfBirth': '1990-01-01T00:00:00.000Z',
      'package': {'name': 'Gói tim mạch'},
      'reason': 'Đau ngực',
      'allergyAlert': 'Penicillin',
    });

    await show([visit('CONFIRMED')]);
    final screen = tester.getSize(find.byType(ListView)).width;
    expect(tester.getSize(find.byType(DoctorAppointmentCard)).width, screen);
    expect(
      find.textContaining(RegExp(r'^Nữ · \d+ tuổi · Chưa đến$')),
      findsOne,
    );
    expect(find.text('Gói tim mạch'), findsOne);
    expect(find.text('Đau ngực'), findsOne);
    expect(find.text('Dị ứng: Penicillin'), findsOne);
    expect(find.byIcon(Icons.chevron_right_outlined), findsOne);

    await show([visit('COMPLETED')]);
    expect(tester.getSize(find.byType(DoctorAppointmentCard)).width, screen);
    expect(find.textContaining(RegExp(r'tuổi · Gói tim mạch$')), findsOne);
    expect(find.text('Đau ngực'), findsNothing);
    expect(find.text('Dị ứng: Penicillin'), findsNothing);
  });

  test('tuổi tính tròn năm, thiếu ngày sinh thì không ghi', () {
    DoctorAppointment born(String? date) =>
        DoctorAppointment.fromJson({'id': 'a', 'patientDateOfBirth': date});
    final day = DateTime(2026, 12, 25);
    expect(born('2000-12-25T00:00:00.000Z').ageLabelOn(day), '26 tuổi');
    expect(born('2000-12-26T00:00:00.000Z').ageLabelOn(day), '25 tuổi');
    expect(born('2026-06-01T00:00:00.000Z').ageLabelOn(day), 'Dưới 1 tuổi');
    expect(born(null).ageLabelOn(day), isNull);
  });

  testWidgets('lịch đã đổi hoặc hủy nằm dưới tiêu đề riêng', (tester) async {
    final repository = _FakeRepository()..status = 'RESCHEDULED';
    await tester.pumpWidget(_app(repository, const DoctorAppointmentsScreen()));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Đã đổi hoặc hủy'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Đã đổi hoặc hủy'), findsOne);
  });

  test('chỉ thao tác hợp lệ ở từng trạng thái', () {
    expect(_appointment('CONFIRMED').awaitsCheckIn, isTrue);
    expect(_appointment('CONFIRMED').canStart, isFalse);
    expect(_appointment('CHECKED_IN').canStart, isTrue);
    expect(_appointment('CHECKED_IN').canCancel, isTrue);
    expect(_appointment('IN_PROGRESS').canComplete, isTrue);
    expect(_appointment('IN_PROGRESS').canCancel, isFalse);
    expect(_appointment('COMPLETED').canStart, isFalse);
    expect(
      _appointment('CANCELLED_BY_PATIENT').statusLabel,
      'Người khám đã hủy',
    );
  });

  test('đọc lịch hẹn kèm thông tin người khám', () {
    final item = DoctorAppointment.fromJson({
      'id': 'a1',
      'bookingCode': 'BK1',
      'status': 'CONFIRMED',
      'startTime': '08:00',
      'endTime': '08:30',
      'patientName': 'An',
      'appointmentDate': '2026-11-20T00:00:00.000Z',
      'facility': {'name': 'Cơ sở chính'},
      'patientGender': 'FEMALE',
      'hasBHYT': true,
      'allergies': 'Hải sản',
    });
    expect(item.facilityName, 'Cơ sở chính');
    expect(item.hasBhyt, isTrue);
    expect(item.hasClinicalInfo, isTrue);
    expect(item.date, DateTime.utc(2026, 11, 20));
  });

  testWidgets('danh sách tải theo cách xem và theo từ khóa tìm', (
    tester,
  ) async {
    final repository = _FakeRepository();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_app(repository, const DoctorAppointmentsScreen()));
    await tester.pumpAndSettle();
    expect(repository.views.last, DoctorAppointmentView.today);
    expect(find.text('Nguyễn Văn An'), findsOneWidget);
    expect(find.text('1 lịch khám'), findsOneWidget);

    // Người tiếp theo đứng riêng ở đầu, không lặp lại trong danh sách.
    expect(find.byKey(const Key('doctor-next-visit')), findsOneWidget);
    expect(find.text('2 hồ sơ còn dở'), findsOneWidget);

    await tester.tap(find.text('Quá giờ 2'));
    await tester.pumpAndSettle();
    expect(repository.views.last, DoctorAppointmentView.overdue);
    expect(find.byKey(const Key('doctor-next-visit')), findsNothing);

    await tester.enterText(
      find.byKey(const Key('doctor-appointments-search')),
      'An',
    );
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(repository.searches.last, 'An');
  });

  testWidgets('bắt đầu khám từ thẻ Người tiếp theo thì vào thẳng ca khám', (
    tester,
  ) async {
    final repository = _FakeRepository();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_app(repository, const DoctorAppointmentsScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Bắt đầu khám'));
    await tester.pumpAndSettle();
    expect(repository.transitions, ['start']);
    expect(find.text('Ca khám'), findsOneWidget);
    expect(find.text('Hoàn tất khám'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
  });

  test('người tiếp theo: đang khám, rồi đã đến, rồi gần giờ nhất', () {
    DoctorWorkspace of(List<DoctorAppointment> today) =>
        DoctorWorkspace(today: today, overdueCount: 0, draftRecordCount: 0);
    final confirmed = _appointment('CONFIRMED', id: 'c');
    final arrived = _appointment('CHECKED_IN', id: 'd');
    final running = _appointment('IN_PROGRESS', id: 'e');
    expect(of([confirmed, arrived, running]).next?.id, 'e');
    expect(of([confirmed, arrived]).next?.id, 'd');
    expect(of([confirmed]).next?.id, 'c');
    expect(of([_appointment('COMPLETED')]).next, isNull);
    // Số đếm đọc từ máy chủ, không đếm danh sách.
    final data = DoctorWorkspace.fromJson({
      'todayAppointments': <Object>[],
      'draftRecords': List.filled(20, <String, Object>{}),
      'counts': {'overdue': 3, 'draftRecords': 27, 'unfinished': 2},
    });
    expect(
      (data.overdueCount, data.draftRecordCount, data.unfinishedCount),
      (3, 27, 2),
    );
  });

  testWidgets('chi tiết: bắt đầu khám rồi hoàn tất, nút đổi theo trạng thái', (
    tester,
  ) async {
    final repository = _FakeRepository();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        repository,
        const DoctorAppointmentDetailScreen(appointmentId: 'a1'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Nguyễn Văn An'), findsOneWidget);
    expect(find.text('Penicillin'), findsOneWidget);
    expect(find.text('Bắt đầu khám'), findsOneWidget);
    expect(find.text('Hoàn tất khám'), findsNothing);

    await tester.tap(find.text('Bắt đầu khám'));
    await tester.pumpAndSettle();
    expect(repository.transitions, ['start']);
    expect(find.text('Hoàn tất khám'), findsOneWidget);
    expect(find.text('Bắt đầu khám'), findsNothing);
    expect(find.byKey(const Key('doctor-appointment-cancel')), findsNothing);

    await tester.tap(find.text('Hoàn tất khám'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hoàn tất').last);
    await tester.pumpAndSettle();
    expect(repository.transitions, ['start', 'complete']);
    expect(find.text('Hoàn tất khám'), findsNothing);
  });

  testWidgets('hoàn tất khám khi kho thiếu thuốc thì hỏi lại rồi mới gửi', (
    tester,
  ) async {
    final repository = _FakeRepository()
      ..status = 'IN_PROGRESS'
      ..stockShort = true;
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        repository,
        const DoctorAppointmentDetailScreen(appointmentId: 'a1'),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hoàn tất khám'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Hoàn tất').last);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Kho không đủ thuốc'), findsOneWidget);
    expect(repository.transitions, isEmpty);
    await tester.tap(find.text('Vẫn hoàn tất'));
    await tester.pumpAndSettle();
    expect(repository.transitions, ['complete:ack']);
  });

  testWidgets('hủy lịch bắt buộc có lý do', (tester) async {
    final repository = _FakeRepository()..status = 'CONFIRMED';
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        repository,
        const DoctorAppointmentDetailScreen(appointmentId: 'a1'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Chờ lễ tân tiếp nhận'), findsOneWidget);
    expect(find.text('Bắt đầu khám'), findsNothing);

    await tester.tap(find.byKey(const Key('doctor-appointment-cancel')));
    await tester.pumpAndSettle();
    final confirm = find.widgetWithText(FilledButton, 'Hủy lịch');
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
    await tester.enterText(
      find.byKey(const Key('reason-field')),
      'Bác sĩ bận đột xuất',
    );
    await tester.pump();
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(repository.transitions, ['cancel:Bác sĩ bận đột xuất']);
  });

  testWidgets('không có quyền thì không hiện nút thao tác', (tester) async {
    final repository = _FakeRepository();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        repository,
        const DoctorAppointmentDetailScreen(appointmentId: 'a1'),
        permissions: const {'appointment.view'},
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Bắt đầu khám'), findsNothing);
    expect(find.byKey(const Key('doctor-appointment-cancel')), findsNothing);
  });
}
