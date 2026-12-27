import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/data/appointments_repository.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/appointment_guide.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/patient_notification.dart';

const _patient = PatientUser(
  id: 'patient-1',
  fullName: 'Nguyễn Văn An',
  phone: '0912345678',
  isEmailVerified: true,
);

final _appointment = PatientAppointment(
  id: 'appointment-1',
  bookingCode: 'HB-1001',
  appointmentDate: '${DateTime.now().year + 1}-01-02',
  startTime: '09:00',
  endTime: '09:30',
  status: PatientAppointmentStatus.confirmed,
  doctorName: 'BS. CKI Trần Minh',
  departmentName: 'Tim mạch',
  reason: 'Khám định kỳ',
  estimatedPrice: 250000,
  finalAmount: 250000,
  guide: _waitingGuide,
);

const _waitingGuide = AppointmentGuide(
  phase: AppointmentPhase.waiting,
  message: 'Còn 2 ngày. Đưa mã khám khi đến quầy tiếp nhận.',
  action: (kind: 'VISIT_CODE', label: 'Mã khám', targetId: null),
  steps: ['Đặt lịch', 'Xác nhận', 'Tiếp nhận', 'Khám', 'Khám xong'],
  currentStep: 1,
);

class _AuthenticatedController extends AuthController {
  @override
  AuthState build() =>
      const AuthState(status: AuthStatus.authenticated, user: _patient);
}

class _DetailRepository extends AppointmentsRepository {
  _DetailRepository()
    : super(Dio(BaseOptions(baseUrl: 'https://example.test/api/v1')));

  @override
  Future<AppointmentPage> list({int page = 1, int limit = 20}) async =>
      AppointmentPage(
        items: [_appointment],
        page: 1,
        total: 1,
        hasNextPage: false,
      );

  @override
  Future<PatientAppointment> getById(String id) async => _appointment;
}

class _RescheduleRepository extends _DetailRepository {
  _RescheduleRepository(this.item);

  final PatientAppointment item;

  @override
  Future<PatientAppointment> getById(String id) async => item;
}

class _CompletedRepository extends _DetailRepository {
  int? sent;

  @override
  Future<PatientAppointment> getById(String id) async =>
      PatientAppointment.fromJson({
        'id': id,
        'bookingCode': 'BK-DONE',
        'status': 'COMPLETED',
      });

  @override
  Future<AppointmentReview?> getReview(String id) async => sent == null
      ? null
      : AppointmentReview(rating: sent!.toDouble(), comment: null);

  @override
  Future<void> submitReview({
    required String id,
    required int doctorRating,
    required int serviceRating,
    required int facilityRating,
    String? comment,
  }) async => sent = doctorRating;
}

void main() {
  testWidgets('lịch đã khám có tab Đánh giá và gửi được', (tester) async {
    await tester.binding.setSurfaceSize(const Size(900, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final repository = _CompletedRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedController.new),
          appointmentsRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MaterialApp(
          home: AppointmentDetailScreen(appointmentId: 'done'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('appointment-tab-review')));
    await tester.pumpAndSettle();
    for (final key in ['doctor', 'service', 'facility']) {
      await tester.tap(find.byKey(Key('review-$key-4')));
    }
    await tester.pump();
    await tester.tap(find.byKey(const Key('review-submit')));
    await tester.pumpAndSettle();
    expect(repository.sent, 4);
    expect(find.text('Bạn đã đánh giá 4,0/5'), findsOneWidget);
  });

  testWidgets(
    'closing cancellation sheet keeps its controller alive through animation',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(900, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith(_AuthenticatedController.new),
            appointmentsRepositoryProvider.overrideWithValue(
              _DetailRepository(),
            ),
          ],
          child: const MaterialApp(
            home: AppointmentDetailScreen(appointmentId: 'appointment-1'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.text('Yêu cầu hủy lịch'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Yêu cầu hủy lịch'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Yêu cầu hủy lịch'));
      await tester.pumpAndSettle();
      expect(find.text('Xác nhận hủy lịch'), findsOneWidget);

      await tester.tap(find.text('Giữ lịch'));
      await tester.pumpAndSettle();

      expect(find.text('Xác nhận hủy lịch'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('đổi lịch: chỉ hiện nút khi máy chủ còn cho đổi', (tester) async {
    await tester.binding.setSurfaceSize(const Size(900, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final open = PatientAppointment.fromJson({
      'id': 'appointment-1',
      'bookingCode': 'BK1',
      'appointmentDate': '2099-01-02',
      'startTime': '09:00',
      'endTime': '09:30',
      'status': 'CONFIRMED',
      'doctor': {'id': 'd1'},
      'reschedule': {'remaining': 2, 'deadline': '2099-01-01T00:00:00.000Z'},
      'guide': {'phase': 'WAITING', 'message': 'Còn thời gian.'},
    });
    expect(open.rescheduleAt(DateTime.now()), RescheduleAvailability.open);
    expect(
      open.rescheduleAt(DateTime.utc(2099, 1, 1)),
      RescheduleAvailability.expired,
    );
    final used = PatientAppointment.fromJson({
      'id': 'a',
      'doctor': {'id': 'd1'},
      'reschedule': {'remaining': 0, 'deadline': '2099-01-01T00:00:00.000Z'},
    });
    expect(used.rescheduleAt(DateTime.now()), RescheduleAvailability.used);
    expect(
      PatientAppointment.fromJson({'id': 'b'}).rescheduleAt(DateTime.now()),
      RescheduleAvailability.none,
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedController.new),
          appointmentsRepositoryProvider.overrideWithValue(
            _RescheduleRepository(open),
          ),
        ],
        child: const MaterialApp(
          home: AppointmentDetailScreen(appointmentId: 'appointment-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final button = find.byKey(const Key('appointment-reschedule'));
    await tester.scrollUntilVisible(
      button,
      350,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.text('Chọn ngày mới'), findsOneWidget);
    await tester.tap(find.byTooltip('Đóng'));
    await tester.pumpAndSettle();
    expect(find.text('Chọn ngày mới'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('does not offer cancellation after the appointment start time', (
    tester,
  ) async {
    final repository = _PastDetailRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedController.new),
          appointmentsRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MaterialApp(
          home: AppointmentDetailScreen(appointmentId: 'past-appointment'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Yêu cầu hủy lịch'), findsNothing);
  });

  for (final (status, phase, label, target) in [
    ('CANCELLED_BY_DOCTOR', 'CLOSED', 'Đặt lại lịch', '/booking'),
    ('RESCHEDULED', 'CLOSED', 'Xem lịch mới', '/appointments/n1'),
    ('COMPLETED', 'DONE', 'Mở hóa đơn', '/invoices/i1'),
  ]) {
    testWidgets('$status: một lời nhắc, nút "$label" mở đúng nơi', (
      tester,
    ) async {
      final item = PatientAppointment.fromJson({
        'id': 'x1',
        'bookingCode': 'BK-X1',
        'status': status,
        'finalAmount': 250000,
        'doctor': {'id': 'd1'},
        'department': {'id': 'k1', 'name': 'Khoa thử'},
        'guide': {
          'phase': phase,
          'message': 'Lời nhắc thử',
          'action': {
            'kind': switch (label) {
              'Đặt lại lịch' => 'REBOOK',
              'Xem lịch mới' => 'APPOINTMENT',
              _ => 'INVOICE',
            },
            'label': label,
            'targetId': target.split('/').last,
          },
          'progress': null,
          'preparation': <Object>[],
        },
      });
      var opened = '';
      Widget page(GoRouterState state) {
        opened = state.uri.toString();
        return const Scaffold();
      }

      final router = GoRouter(
        initialLocation: '/start',
        routes: [
          GoRoute(
            path: '/start',
            builder: (_, _) =>
                const AppointmentDetailScreen(appointmentId: 'x1'),
          ),
          for (final path in ['/booking', '/appointments/:id', '/invoices/:id'])
            GoRoute(path: path, builder: (_, state) => page(state)),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith(_AuthenticatedController.new),
            appointmentsRepositoryProvider.overrideWithValue(
              _RescheduleRepository(item),
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Lời nhắc thử'), findsOneWidget);
      expect(find.text('Chi phí dự kiến'), findsNothing);
      expect(find.text('Hành trình lịch khám'), findsNothing);
      expect(find.byKey(const Key('appointment-show-qr')), findsNothing);
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(opened, startsWith(target));
      if (target == '/booking') expect(opened, contains('doctorId=d1'));
    });
  }

  testWidgets(
    'explains that a notification event can differ from current status',
    (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith(_AuthenticatedController.new),
            appointmentsRepositoryProvider.overrideWithValue(
              _DetailRepository(),
            ),
          ],
          child: MaterialApp(
            home: AppointmentDetailScreen(
              appointmentId: 'appointment-1',
              notificationType: PatientNotificationType.appointmentCancelled,
              notificationPublishedAt: DateTime(2030, 1, 2, 9),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Hủy lịch khám'), findsOneWidget);
      expect(
        find.textContaining('Thông tin bên dưới là trạng thái mới nhất'),
        findsOneWidget,
      );
      expect(find.text('Đã xác nhận'), findsOneWidget);
      expect(find.byKey(const Key('appointment-add-calendar')), findsOneWidget);
      expect(find.byKey(const Key('appointment-show-qr')), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('appointment-show-qr')));
      await tester.tap(find.byKey(const Key('appointment-show-qr')));
      await tester.pumpAndSettle();

      expect(find.text('Mã khám'), findsWidgets);
      expect(find.text('HB-1001'), findsNWidgets(2));
      expect(find.textContaining('Không gửi ảnh mã này'), findsOneWidget);

      await tester.tap(find.byTooltip('Đóng'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Hành trình lịch khám'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Hành trình lịch khám'), findsOneWidget);
    },
  );
}

class _PastDetailRepository extends _DetailRepository {
  final _past = PatientAppointment(
    id: 'past-appointment',
    bookingCode: 'HB-PAST',
    appointmentDate: '${DateTime.now().year - 1}-01-02',
    startTime: '09:00',
    endTime: '09:30',
    status: PatientAppointmentStatus.confirmed,
    doctorName: 'BS. CKI Trần Minh',
    departmentName: 'Tim mạch',
    finalAmount: 250000,
  );

  @override
  Future<PatientAppointment> getById(String id) async => _past;
}
