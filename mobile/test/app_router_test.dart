import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/app/hospital_booking_app.dart';
import 'package:hospital_booking_mobile/app/router/app_router.dart';
import 'package:hospital_booking_mobile/core/config/app_config.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/auth_session.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/data/booking_catalog_repository.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/onboarding/application/onboarding_controller.dart';

class _OtpFlowAuthController extends AuthController {
  final _requestGate = Completer<void>();

  @override
  AuthState build() => const AuthState.unauthenticated();

  @override
  Future<bool> requestOtp(
    String email, {
    String? returnTo,
    String? termsVersion,
  }) async {
    state = AuthState(
      status: AuthStatus.requestingOtp,
      email: email,
      returnTo: returnTo,
    );
    await _requestGate.future;
    state = AuthState(
      status: AuthStatus.awaitingOtp,
      email: email,
      challenge: OtpChallenge(
        challengeId: 'challenge-test',
        expiresAt: DateTime(2030),
      ),
      returnTo: returnTo,
    );
    return true;
  }

  @override
  Future<bool> verifyOtp(String otp) async {
    state = state.copyWith(status: AuthStatus.verifyingOtp);
    state = AuthState(
      status: AuthStatus.authenticated,
      user: const PatientUser(
        id: 'patient-1',
        fullName: 'Nguyễn Văn An',
        isEmailVerified: true,
      ),
      returnTo: state.returnTo,
    );
    return true;
  }

  void completeRequest() => _requestGate.complete();
}

class _SeenOnboardingController extends OnboardingController {
  @override
  Future<bool> build() async => true;
}

class _IdleHomeContentController extends HomeContentController {
  @override
  HomeContentState build() => const HomeContentState();
}

class _GuestAuthController extends AuthController {
  @override
  AuthState build() => const AuthState.unauthenticated();
}

class _AuthenticatedController extends AuthController {
  @override
  AuthState build() => const AuthState(
    status: AuthStatus.authenticated,
    user: PatientUser(
      id: 'patient-1',
      fullName: 'Nguyễn Văn An',
      isEmailVerified: true,
    ),
  );
}

class _IdleAppointmentsController extends AppointmentsController {
  @override
  AppointmentsState build() => const AppointmentsState();
}

class _EmptyNotificationsController extends NotificationsController {
  @override
  NotificationsState build() => const NotificationsState();
}

class _EnabledPushController extends PushNotificationsController {
  @override
  PushNotificationsState build() => const PushNotificationsState(
    permission: PushPermissionStatus.authorized,
    isCheckingPermission: false,
    isTokenRegistered: true,
  );
}

const _testDoctor = CatalogDoctor(
  id: 'doctor-1',
  fullName: 'Nguyễn Văn An',
  departmentId: 'department-1',
  departmentName: 'Tim mạch',
  consultationFee: 250000,
);

class _DoctorDetailBookingCatalogRepository extends BookingCatalogRepository {
  _DoctorDetailBookingCatalogRepository() : super(Dio());

  @override
  Future<CatalogDoctor> fetchDoctor(String doctorId) async => _testDoctor;
}

class _CatalogBookingFlowController extends BookingFlowController {
  @override
  BookingFlowState build() => const BookingFlowState(
    departments: [CatalogDepartment(id: 'department-1', name: 'Tim mạch')],
    doctors: [_testDoctor],
  );
}

void main() {
  testWidgets(
    'requesting OTP switches the login screen to the code step in place',
    (tester) async {
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(
            AppConfig(
              environment: AppEnvironment.development,
              apiBaseUrl: 'https://example.test/api/v1',
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 15),
              enableNetworkLogs: false,
            ),
          ),
          authControllerProvider.overrideWith(_OtpFlowAuthController.new),
          onboardingControllerProvider.overrideWith(
            _SeenOnboardingController.new,
          ),
          homeContentControllerProvider.overrideWith(
            _IdleHomeContentController.new,
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const HospitalBookingApp(),
        ),
      );
      await tester.pumpAndSettle();
      container.read(appRouterProvider).go('/login');
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(EditableText), 'an@example.test');
      await tester.tap(find.text('Gửi mã'));
      await tester.pump();

      expect(find.text('Đăng nhập người khám'), findsOneWidget);
      expect(find.text('Chăm sóc sức khỏe dễ dàng hơn'), findsNothing);

      final authController =
          container.read(authControllerProvider.notifier)
              as _OtpFlowAuthController;
      authController.completeRequest();
      await tester.pumpAndSettle();

      expect(find.text('Nhập mã 6 số'), findsOneWidget);
      expect(find.text('Chăm sóc sức khỏe dễ dàng hơn'), findsNothing);
    },
  );

  testWidgets('floating navigation preserves branch history for system back', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_GuestAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        bookingFlowControllerProvider.overrideWith(
          _CatalogBookingFlowController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    for (var index = 0; index < 5; index += 1) {
      expect(
        find.byKey(ValueKey('main-navigation-item-$index')),
        findsOneWidget,
      );
    }
    await tester.tap(find.byKey(const ValueKey('main-navigation-item-2')));
    await tester.pumpAndSettle();

    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/booking',
    );
    expect(find.byKey(const ValueKey('booking-pick-doctor')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('main-navigation-item-0')));
    await tester.pumpAndSettle();

    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/home',
    );

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/booking',
    );

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/home',
    );

    unawaited(container.read(appRouterProvider).push<void>('/chatbot'));
    await tester.pumpAndSettle();
    expect(find.text('Trợ lý Kun'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/home',
    );
  });

  testWidgets('booking opened from chatbot returns to the conversation', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_GuestAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        bookingFlowControllerProvider.overrideWith(
          _CatalogBookingFlowController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    final router = container.read(appRouterProvider);
    router.go('/chatbot');
    await tester.pumpAndSettle();
    router.go('/booking?origin=chatbot');
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('booking-pick-doctor')), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(router.routeInformationProvider.value.uri.path, '/chatbot');
    expect(find.text('Trợ lý Kun'), findsOneWidget);
  });

  testWidgets(
    'trang chủ, Kun, đặt lịch: lùi từng màn về đúng chỗ, không thoát app giữa chừng',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(430, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(
            AppConfig(
              environment: AppEnvironment.development,
              apiBaseUrl: 'https://example.test/api/v1',
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 15),
              enableNetworkLogs: false,
            ),
          ),
          authControllerProvider.overrideWith(_GuestAuthController.new),
          onboardingControllerProvider.overrideWith(
            _SeenOnboardingController.new,
          ),
          homeContentControllerProvider.overrideWith(
            _IdleHomeContentController.new,
          ),
          bookingFlowControllerProvider.overrideWith(
            _CatalogBookingFlowController.new,
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const HospitalBookingApp(),
        ),
      );
      await tester.pumpAndSettle();

      final router = container.read(appRouterProvider);
      String path() => router.state.uri.path;
      unawaited(router.push<void>('/chatbot'));
      await tester.pumpAndSettle();
      openBookingFromCurrentRoute(
        tester.element(find.text('Trợ lý Kun')),
        '/booking?origin=chatbot',
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('booking-pick-doctor')), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(path(), '/chatbot');
      expect(router.canPop(), isTrue);

      expect(await tester.binding.handlePopRoute(), isTrue);
      await tester.pumpAndSettle();
      expect(path(), '/home');
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'màn không còn gì phía sau thì lùi về trang chủ; chỉ ở trang chủ mới thoát',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(430, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(
            AppConfig(
              environment: AppEnvironment.development,
              apiBaseUrl: 'https://example.test/api/v1',
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 15),
              enableNetworkLogs: false,
            ),
          ),
          authControllerProvider.overrideWith(_GuestAuthController.new),
          onboardingControllerProvider.overrideWith(
            _SeenOnboardingController.new,
          ),
          homeContentControllerProvider.overrideWith(
            _IdleHomeContentController.new,
          ),
          bookingFlowControllerProvider.overrideWith(
            _CatalogBookingFlowController.new,
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const HospitalBookingApp(),
        ),
      );
      await tester.pumpAndSettle();

      final router = container.read(appRouterProvider);
      router.go('/chatbot');
      await tester.pumpAndSettle();
      expect(router.canPop(), isFalse);

      expect(await tester.binding.handlePopRoute(), isTrue);
      await tester.pumpAndSettle();
      expect(router.state.uri.path, '/home');
      expect(await tester.binding.handlePopRoute(), isFalse);
    },
  );

  testWidgets('services and appointments are stable main branches', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_AuthenticatedController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        notificationsControllerProvider.overrideWith(
          _EmptyNotificationsController.new,
        ),
        pushNotificationsControllerProvider.overrideWith(
          _EnabledPushController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('main-navigation-item-1')));
    await tester.pumpAndSettle();
    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/services',
    );

    await tester.tap(find.byKey(const ValueKey('main-navigation-item-3')));
    await tester.pumpAndSettle();
    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/appointments',
    );

    await tester.tap(find.byKey(const ValueKey('main-navigation-item-0')));
    await tester.pumpAndSettle();
    expect(
      container.read(appRouterProvider).routeInformationProvider.value.uri.path,
      '/home',
    );
  });

  testWidgets('OTP login returns to the protected destination', (tester) async {
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_OtpFlowAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        appointmentsControllerProvider.overrideWith(
          _IdleAppointmentsController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    container.read(appRouterProvider).go('/appointments');
    await tester.pumpAndSettle();
    // Khối đăng nhập nằm ngay trong màn lịch hẹn.
    expect(find.textContaining('Đăng nhập để xem lịch hẹn'), findsOneWidget);
    expect(find.text('Đăng nhập người khám'), findsOneWidget);

    await tester.enterText(find.byType(EditableText), 'an@example.test');
    await tester.tap(find.text('Gửi mã'));
    await tester.pump();
    final authController =
        container.read(authControllerProvider.notifier)
            as _OtpFlowAuthController;
    authController.completeRequest();
    await tester.pumpAndSettle();

    // Đủ 6 số thì tự xác nhận, không cần bấm nút.
    await tester.enterText(find.byType(EditableText), '123456');
    await tester.pumpAndSettle();

    expect(find.text('Lịch khám của tôi'), findsWidgets);
    expect(find.text('Đăng nhập người khám'), findsNothing);
    // Lịch hẹn là tab gốc nên không có nút quay lại.
    expect(find.byTooltip('Quay lại'), findsNothing);
  });

  testWidgets('public department routes remain available to guests', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_GuestAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        bookingFlowControllerProvider.overrideWith(
          _CatalogBookingFlowController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    container.read(appRouterProvider).go('/departments');
    await tester.pumpAndSettle();
    expect(find.text('Tìm đúng nơi chăm sóc'), findsOneWidget);

    container.read(appRouterProvider).go('/departments/department-1');
    await tester.pumpAndSettle();
    expect(find.text('Đặt lịch chuyên khoa'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('department-tab-doctors')));
    await tester.pumpAndSettle();
    expect(find.text('Nguyễn Văn An'), findsOneWidget);
  });

  testWidgets('doctor to department navigation preserves the back stack', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_GuestAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        bookingFlowControllerProvider.overrideWith(
          _CatalogBookingFlowController.new,
        ),
        bookingCatalogRepositoryProvider.overrideWithValue(
          _DoctorDetailBookingCatalogRepository(),
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    final router = container.read(appRouterProvider);
    unawaited(router.push('/doctors/doctor-1'));
    await tester.pumpAndSettle();
    expect(find.text('Thông tin'), findsOneWidget);

    final departmentLink = find.text('Xem chuyên khoa Tim mạch');
    await tester.ensureVisible(departmentLink);
    await tester.tap(departmentLink);
    await tester.pumpAndSettle();
    expect(find.text('Đặt lịch chuyên khoa'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Thông tin'), findsOneWidget);
    expect(find.text('Xem chuyên khoa Tim mạch'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(router.routeInformationProvider.value.uri.path, '/home');
    expect(
      find.byKey(const ValueKey('main-navigation-item-0')),
      findsOneWidget,
    );
  });

  testWidgets('empty notification inbox switches to appointments safely', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(430, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_AuthenticatedController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        appointmentsControllerProvider.overrideWith(
          _IdleAppointmentsController.new,
        ),
        notificationsControllerProvider.overrideWith(
          _EmptyNotificationsController.new,
        ),
        pushNotificationsControllerProvider.overrideWith(
          _EnabledPushController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    final router = container.read(appRouterProvider);
    unawaited(router.push('/notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Chưa có thông báo'), findsOneWidget);

    await tester.tap(find.text('Xem lịch khám'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Lịch khám của tôi'), findsWidgets);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Chưa có thông báo'), findsOneWidget);
  });

  testWidgets('route changes dismiss the global notification snackbar', (
    tester,
  ) async {
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_AuthenticatedController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        notificationsControllerProvider.overrideWith(
          _EmptyNotificationsController.new,
        ),
        pushNotificationsControllerProvider.overrideWith(
          _EnabledPushController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    rootScaffoldMessengerKey.currentState!.showSnackBar(
      const SnackBar(
        content: Text('Thông báo đang hiển thị'),
        action: SnackBarAction(label: 'Xem', onPressed: _noop),
      ),
    );
    await tester.pump();
    expect(find.text('Thông báo đang hiển thị'), findsOneWidget);

    unawaited(container.read(appRouterProvider).push('/notifications'));
    await tester.pumpAndSettle();

    expect(find.text('Thông báo đang hiển thị'), findsNothing);
    expect(
      find.descendant(
        of: find.byType(AppBar),
        matching: find.text('Thông báo'),
      ),
      findsOneWidget,
    );
  });

  testWidgets('direct department routes fall back inside the app', (
    tester,
  ) async {
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
        authControllerProvider.overrideWith(_GuestAuthController.new),
        onboardingControllerProvider.overrideWith(
          _SeenOnboardingController.new,
        ),
        homeContentControllerProvider.overrideWith(
          _IdleHomeContentController.new,
        ),
        bookingFlowControllerProvider.overrideWith(
          _CatalogBookingFlowController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const HospitalBookingApp(),
      ),
    );
    await tester.pumpAndSettle();

    final router = container.read(appRouterProvider);
    router.go('/departments/department-1');
    await tester.pumpAndSettle();

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(router.routeInformationProvider.value.uri.path, '/departments');

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(router.routeInformationProvider.value.uri.path, '/home');
  });
}

void _noop() {}
