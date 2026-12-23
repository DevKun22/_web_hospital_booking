import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/router/route_guard.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/storage/token_storage.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_auth_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_login_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_today_screen.dart';

class _FakeRepository implements DoctorAuthRepository {
  bool wrongOtp = false;
  bool loggedOut = false;
  final loginErrors = <ApiException>[];
  DoctorSession? stored;

  @override
  Future<DoctorOtpChallenge> login(String email, String password) async {
    if (loginErrors.isNotEmpty) throw loginErrors.removeAt(0);
    return DoctorOtpChallenge(
      challengeId: 'c1',
      expiresAt: DateTime.now().add(const Duration(minutes: 5)),
      maskedTarget: 'n***@gmail.com',
    );
  }

  @override
  Future<DoctorSession> verifyOtp({
    required String challengeId,
    required String otp,
  }) async {
    if (wrongOtp) {
      throw const ApiException(
        kind: ApiErrorKind.unauthorized,
        statusCode: 401,
        message: 'Mã OTP không chính xác',
      );
    }
    return stored = const DoctorSession(
      accessToken: 'a',
      refreshToken: 'rrrrrrrrrrrrrrrrrrrrrrrr',
      user: DoctorUser(id: 'u1', fullName: 'Trần Hồng Vy'),
    );
  }

  @override
  Future<DoctorSession?> restoreSession() async => stored;

  @override
  Future<DoctorUser> fetchCurrentUser() async => DoctorUser(
    id: 'u1',
    fullName: 'Trần Hồng Vy',
    mustChangePassword: mustChange,
    permissions: const {'schedule.lock'},
  );

  String? changedTo;
  bool mustChange = false;
  bool wrongCurrent = false;

  @override
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    if (wrongCurrent) {
      throw const ApiException(
        kind: ApiErrorKind.validation,
        statusCode: 400,
        message: 'Mật khẩu hiện tại không chính xác',
      );
    }
    changedTo = newPassword;
    mustChange = false;
  }

  @override
  Future<void> logout() async {
    loggedOut = true;
    stored = null;
  }
}

ProviderContainer _container(_FakeRepository repository) {
  final container = ProviderContainer(
    overrides: [doctorAuthRepositoryProvider.overrideWithValue(repository)],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('đăng nhập hai bước: mật khẩu rồi mã, kèm quyền của vai', () async {
    final repository = _FakeRepository();
    final container = _container(repository);
    final controller = container.read(doctorAuthControllerProvider.notifier);
    await controller.bootstrap();
    expect(
      container.read(doctorAuthControllerProvider).status,
      DoctorAuthStatus.unauthenticated,
    );

    expect(await controller.login('a@b.vn', 'matkhau1'), isTrue);
    expect(
      container.read(doctorAuthControllerProvider).status,
      DoctorAuthStatus.awaitingOtp,
    );

    expect(await controller.verifyOtp('123456'), isTrue);
    final state = container.read(doctorAuthControllerProvider);
    expect(state.isAuthenticated, isTrue);
    expect(state.user!.can('schedule.lock'), isTrue);
    expect(state.user!.can('record.edit'), isFalse);
  });

  test(
    'sai mã thì ở lại bước nhập mã, đăng xuất thì về chưa đăng nhập',
    () async {
      final repository = _FakeRepository()..wrongOtp = true;
      final container = _container(repository);
      final controller = container.read(doctorAuthControllerProvider.notifier);
      await controller.bootstrap();
      await controller.login('a@b.vn', 'matkhau1');

      expect(await controller.verifyOtp('000000'), isFalse);
      final state = container.read(doctorAuthControllerProvider);
      expect(state.status, DoctorAuthStatus.awaitingOtp);
      expect(state.error, isNotNull);

      repository.wrongOtp = false;
      expect(await controller.verifyOtp('123456'), isTrue);
      await controller.logout();
      expect(repository.loggedOut, isTrue);
      expect(
        container.read(doctorAuthControllerProvider).status,
        DoctorAuthStatus.unauthenticated,
      );
    },
  );

  test('đăng xuất xóa dữ liệu bác sĩ đang giữ trong bộ nhớ', () async {
    final repository = _FakeRepository();
    final container = ProviderContainer(
      overrides: [
        doctorAuthRepositoryProvider.overrideWithValue(repository),
        doctorAppointmentsRepositoryProvider.overrideWithValue(
          _OneAppointment(),
        ),
      ],
    );
    addTearDown(container.dispose);
    final auth = container.read(doctorAuthControllerProvider.notifier);
    await auth.bootstrap();
    await auth.login('a@b.vn', 'matkhau1');
    await auth.verifyOtp('123456');

    final list = container.read(doctorAppointmentsControllerProvider.notifier);
    await list.load();
    expect(
      container.read(doctorAppointmentsControllerProvider).items,
      hasLength(1),
    );

    await auth.logout();
    expect(container.read(doctorAppointmentsControllerProvider).items, isEmpty);
  });

  test('phiên đã lưu được khôi phục khi mở lại app', () async {
    final repository = _FakeRepository()
      ..stored = const DoctorSession(
        accessToken: 'a',
        refreshToken: 'rrrrrrrrrrrrrrrrrrrrrrrr',
        user: DoctorUser(id: 'u1', fullName: 'Trần Hồng Vy'),
      );
    final container = _container(repository);
    await container.read(doctorAuthControllerProvider.notifier).bootstrap();
    expect(
      container.read(doctorAuthControllerProvider).isAuthenticated,
      isTrue,
    );
  });

  test('định tuyến khu vực bác sĩ tách khỏi người khám', () {
    String? go(
      DoctorAuthStatus doctor,
      String location, [
      AuthStatus patient = AuthStatus.unauthenticated,
    ]) => resolveDoctorRedirect(
      doctorStatus: doctor,
      patientStatus: patient,
      location: location,
    );
    expect(go(DoctorAuthStatus.unauthenticated, '/doctor'), '/doctor/login');
    expect(
      go(DoctorAuthStatus.unauthenticated, '/doctor/account'),
      '/doctor/login',
    );
    expect(go(DoctorAuthStatus.unauthenticated, '/doctor/login'), isNull);
    expect(go(DoctorAuthStatus.authenticated, '/doctor/login'), '/doctor');
    expect(go(DoctorAuthStatus.authenticated, '/doctor'), isNull);
    expect(go(DoctorAuthStatus.bootstrapping, '/doctor'), isNull);
    expect(go(DoctorAuthStatus.authenticated, '/home'), '/doctor');
    expect(go(DoctorAuthStatus.unauthenticated, '/home'), isNull);
    expect(go(DoctorAuthStatus.unauthenticated, '/doctors'), isNull);
    expect(go(DoctorAuthStatus.unauthenticated, '/doctors/doc-1'), isNull);
    expect(
      go(DoctorAuthStatus.authenticated, '/home', AuthStatus.authenticated),
      isNull,
    );
  });

  test('kho token của bác sĩ tách khỏi người khám', () async {
    final patient = MemoryTokenStorage()..refreshToken = 'patient';
    final doctor = MemoryTokenStorage();
    expect(await doctor.readRefreshToken(), isNull);
    expect(await patient.readRefreshToken(), 'patient');
  });

  testWidgets('màn đăng nhập bác sĩ: nhập email, mật khẩu rồi mã', (
    tester,
  ) async {
    final repository = _FakeRepository();
    final router = GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => const DoctorLoginScreen()),
        GoRoute(
          path: '/doctor',
          builder: (_, _) => const Text('Khu vực bác sĩ'),
        ),
        GoRoute(path: '/home', builder: (_, _) => const Text('Trang chủ')),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [doctorAuthRepositoryProvider.overrideWithValue(repository)],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Đăng nhập dành cho bác sĩ'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('doctor-email')), 'a@b.vn');
    await tester.enterText(
      find.byKey(const Key('doctor-password')),
      'matkhau1',
    );
    await tester.tap(find.text('Gửi mã xác thực'));
    await tester.pumpAndSettle();
    expect(find.text('Nhập mã xác thực'), findsOneWidget);
    expect(find.textContaining('n***@gmail.com'), findsOneWidget);

    await tester.enterText(find.byType(EditableText).first, '123456');
    await tester.pumpAndSettle();
    expect(find.text('Khu vực bác sĩ'), findsOneWidget);
  });

  testWidgets(
    'đăng nhập sai báo số lần còn lại, bị khóa thì đếm ngược và khóa nút',
    (tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      final repository = _FakeRepository()
        ..loginErrors.addAll(const [
          ApiException(
            kind: ApiErrorKind.unauthorized,
            statusCode: 401,
            message: 'Email hoặc mật khẩu không chính xác',
            attemptsLeft: 2,
          ),
          ApiException(
            kind: ApiErrorKind.rateLimited,
            statusCode: 429,
            code: 'LOGIN_RATE_LIMITED',
            message: 'Đăng nhập tạm thời bị khóa',
            retryAfterSeconds: 300,
          ),
        ]);
      final router = GoRouter(
        routes: [
          GoRoute(path: '/', builder: (_, _) => const DoctorLoginScreen()),
          GoRoute(path: '/home', builder: (_, _) => const Text('Trang chủ')),
        ],
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            doctorAuthRepositoryProvider.overrideWithValue(repository),
          ],
          child: MaterialApp.router(
            theme: AppTheme.light,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('doctor-email')), 'a@b.vn');
      await tester.enterText(
        find.byKey(const Key('doctor-password')),
        'matkhau1',
      );
      await tester.tap(find.text('Gửi mã xác thực'));
      await tester.pump();
      await tester.pump();
      expect(find.text('Còn 2 lần thử trước khi bị khóa tạm.'), findsOneWidget);

      await tester.tap(find.text('Gửi mã xác thực'));
      await tester.pump();
      await tester.pump();
      expect(find.byKey(const Key('doctor-login-lock')), findsOneWidget);
      expect(find.textContaining('Thử lại sau'), findsOneWidget);
      final button = tester.widget<FilledButton>(
        find.ancestor(
          of: find.text('Gửi mã xác thực'),
          matching: find.byType(FilledButton),
        ),
      );
      expect(button.onPressed, isNull);
    },
  );

  testWidgets('màn Hôm nay hiện lời chào, số việc và lịch trong ngày', (
    tester,
  ) async {
    const workspace = DoctorWorkspace(
      today: [
        DoctorAppointment(
          id: 'a1',
          bookingCode: 'BK1',
          status: 'CONFIRMED',
          startTime: '08:00',
          endTime: '08:30',
          patientName: 'Nguyễn Văn An',
          reason: 'Đau đầu',
        ),
        DoctorAppointment(
          id: 'a2',
          bookingCode: 'BK2',
          status: 'COMPLETED',
          startTime: '09:00',
          endTime: '09:30',
          patientName: 'Lê Thị Bình',
        ),
      ],
      checkedInCount: 0,
      inProgressCount: 1,
      draftRecordCount: 3,
      draftPrescriptionCount: 0,
      slotTotal: 20,
      slotBooked: 8,
      slotLocked: 1,
    );
    final repository = _FakeRepository();
    final container = ProviderContainer(
      overrides: [
        doctorAuthRepositoryProvider.overrideWithValue(repository),
        doctorWorkspaceProvider.overrideWith((ref) async => workspace),
      ],
    );
    addTearDown(container.dispose);
    await container.read(doctorAuthControllerProvider.notifier).bootstrap();
    await container
        .read(doctorAuthControllerProvider.notifier)
        .login('a@b.vn', 'matkhau1');
    await container
        .read(doctorAuthControllerProvider.notifier)
        .verifyOtp('123456');

    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light,
          home: const DoctorTodayScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Xin chào, Trần Hồng Vy'), findsOneWidget);
    expect(find.text('1'), findsWidgets);
    expect(find.text('8/20'), findsOneWidget);
    expect(find.text('Nguyễn Văn An'), findsOneWidget);
    expect(find.text('Đã xác nhận'), findsOneWidget);
    expect(find.text('Đã khám xong'), findsOneWidget);
    expect(find.text('Còn phải khám'), findsOneWidget);
  });
}

class _OneAppointment extends DoctorAppointmentsRepository {
  _OneAppointment() : super(Dio());

  @override
  Future<CatalogPage<DoctorAppointment>> fetchPage({
    required DoctorAppointmentView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async => CatalogPage(
    items: const [
      DoctorAppointment(
        id: 'a1',
        bookingCode: 'BK1',
        status: 'CONFIRMED',
        startTime: '08:00',
        endTime: '08:30',
        patientName: 'An',
      ),
    ],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  );
}
