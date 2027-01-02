import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/hospital_booking_app.dart';
import 'package:hospital_booking_mobile/app/navigation/app_link.dart';
import 'package:hospital_booking_mobile/app/router/app_router.dart';
import 'package:hospital_booking_mobile/core/config/app_config.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/onboarding/application/onboarding_controller.dart';

// Mỗi màn chỉ nằm một lần trong chồng màn, dù mở từ thông báo, trang thanh toán hay nút liên kết: vuốt lùi một lần là rời màn.

class _SeenOnboardingController extends OnboardingController {
  @override
  Future<bool> build() async => true;
}

class _IdleHomeContentController extends HomeContentController {
  @override
  HomeContentState build() => const HomeContentState();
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

class _Push extends PushNotificationsController {
  @override
  PushNotificationsState build() => const PushNotificationsState(
    permission: PushPermissionStatus.authorized,
    isCheckingPermission: false,
    isTokenRegistered: true,
  );

  void tap(String location) => state = state.copyWith(
    navigationDestination: location,
    messageEvent: state.messageEvent + 1,
  );

  void receive() =>
      state = state.copyWith(messageEvent: state.messageEvent + 1);
}

void main() {
  late GoRouter router;
  late _Push push;

  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 6; i += 1) {
      await tester.pump(const Duration(milliseconds: 200));
    }
  }

  /// Chạy với app thật và bộ định tuyến thật; chỉ thay dữ liệu để không gọi mạng.
  void appTest(String name, Future<void> Function(WidgetTester tester) body) {
    testWidgets(name, (tester) async {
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
          pushNotificationsControllerProvider.overrideWith(_Push.new),
        ],
      );
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const HospitalBookingApp(),
        ),
      );
      await settle(tester);
      router = container.read(appRouterProvider);
      push =
          container.read(pushNotificationsControllerProvider.notifier) as _Push;
      await body(tester);
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(seconds: 40));
    });
  }

  List<String> stack() => [
    for (final match in router.routerDelegate.currentConfiguration.matches)
      match.matchedLocation,
  ];

  appTest('chạm thông báo của hóa đơn đang mở: lùi một lần là về màn trước', (
    tester,
  ) async {
    unawaited(router.push('/invoices/x'));
    await settle(tester);
    push.tap('/invoices/x');
    await settle(tester);
    expect(stack(), ['/home', '/invoices/x']);

    await tester.binding.handlePopRoute();
    await settle(tester);
    expect(stack(), ['/home']);
  });

  appTest('nhiều thông báo của cùng lịch hẹn vẫn chỉ một màn', (tester) async {
    unawaited(router.push('/appointments/x'));
    await settle(tester);
    for (final type in ['APPOINTMENT_CONFIRMED', 'APPOINTMENT_CHECKED_IN']) {
      push.tap('/appointments/x?origin=notification&notificationType=$type');
      await settle(tester);
    }
    expect(stack(), ['/home', '/appointments/x']);

    push.tap('/appointments/khac?origin=notification');
    await settle(tester);
    expect(stack(), ['/home', '/appointments/x', '/appointments/khac']);
  });

  appTest('màn nằm phía sau thì quay về, đóng cả bảng đang mở phía trên', (
    tester,
  ) async {
    for (final location in ['/appointments/x', '/invoices/x']) {
      unawaited(router.push(location));
      await settle(tester);
    }
    unawaited(
      showModalBottomSheet<void>(
        context: router.routerDelegate.navigatorKey.currentContext!,
        builder: (_) => const Text('Bảng đang mở'),
      ),
    );
    await settle(tester);
    expect(find.text('Bảng đang mở'), findsOneWidget);

    openScreen(router, '/appointments/x');
    await settle(tester);
    expect(find.text('Bảng đang mở'), findsNothing);
    expect(stack(), ['/home', '/appointments/x']);
  });

  appTest('màn đang giữ nội dung chưa lưu không bị đóng', (tester) async {
    unawaited(router.push('/invoices/x'));
    await settle(tester);
    unawaited(
      showDialog<void>(
        context: router.routerDelegate.navigatorKey.currentContext!,
        builder: (_) => const PopScope(canPop: false, child: Text('Đang nhập')),
      ),
    );
    unawaited(router.push('/support'));
    await settle(tester);

    push.tap('/invoices/x');
    await settle(tester);
    expect(find.text('Đang nhập', skipOffstage: false), findsOneWidget);
  });

  appTest('thông báo khác đến sát lúc chạm không mở màn hai lần', (
    tester,
  ) async {
    push
      ..tap('/invoices/x')
      ..receive();
    await settle(tester);
    expect(stack(), ['/home', '/invoices/x']);
  });

  appTest('từ trang thanh toán về app giữ các màn đã đi qua', (tester) async {
    router.go('/appointments');
    await settle(tester);
    unawaited(router.push('/invoices/x'));
    await settle(tester);

    await tester.binding.handlePushRoute('devkuncare://app/invoices/x');
    await settle(tester);
    push.tap('/invoices/x');
    await settle(tester);
    expect(stack(), ['/appointments', '/invoices/x']);

    await tester.binding.handlePopRoute();
    await settle(tester);
    expect(stack(), ['/appointments']);
  });

  appTest('danh sách đơn của hai lần khám là hai màn khác nhau', (
    tester,
  ) async {
    openScreen(router, '/prescriptions?visit=a');
    await settle(tester);
    openScreen(router, '/prescriptions?visit=b');
    await settle(tester);
    expect(stack(), ['/home', '/prescriptions', '/prescriptions']);
  });

  test('chỉ nhận liên kết của app và không mở chồng một tab', () {
    String? of(String uri) => appLinkLocation(Uri.parse(uri));
    expect(of('devkuncare://app/invoices/x?a=1'), '/invoices/x?a=1');
    expect(of('devkuncare://app/invoices'), '/invoices');
    expect(of('devkuncare://app/appointments'), isNull);
    expect(of('devkuncare://app'), isNull);
    expect(of('devkuncare://khac/invoices/x'), isNull);
    expect(of('/invoices/x'), isNull);
  });
}
