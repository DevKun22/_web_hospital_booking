import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_submission.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/profile/application/patient_profile_controller.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/profile_screen.dart';

const _user = PatientUser(
  id: 'patient-1',
  fullName: 'Nguyễn Văn An',
  phone: '0912345678',
  email: 'an@example.test',
  isEmailVerified: true,
);

const _profile = PatientProfile(
  id: 'patient-1',
  fullName: 'Nguyễn Văn An',
  phone: '0912345678',
  email: 'an@example.test',
  isEmailVerified: true,
  hasBhyt: false,
);

class _AuthenticatedController extends AuthController {
  int logoutCalls = 0;

  @override
  AuthState build() =>
      const AuthState(status: AuthStatus.authenticated, user: _user);

  @override
  Future<bool> logout() async {
    if (state.isLoggingOut) return false;
    logoutCalls += 1;
    state = const AuthState(status: AuthStatus.loggingOut, user: _user);
    await Future<void>.delayed(const Duration(milliseconds: 10));
    state = const AuthState.loggedOut();
    return true;
  }
}

class _LoadedProfileController extends PatientProfileController {
  @override
  PatientProfileState build() => const PatientProfileState(profile: _profile);
}

class _EnabledPushController extends PushNotificationsController {
  @override
  PushNotificationsState build() => const PushNotificationsState(
    permission: PushPermissionStatus.authorized,
    isCheckingPermission: false,
    isTokenRegistered: true,
  );
}

class _IdleSubmissionController extends BookingSubmissionController {
  @override
  BookingSubmissionState build() => const BookingSubmissionState.idle();
}

class _PendingSubmissionController extends BookingSubmissionController {
  bool discardCalled = false;

  @override
  BookingSubmissionState build() => BookingSubmissionState(
    status: BookingSubmissionStatus.awaitingOtp,
    pending: PendingBooking(
      appointmentId: 'appointment-1',
      bookingCode: 'HB-1001',
      patientPhone: '0912345678',
      expiresIn: 300,
      holdExpiresAt: DateTime.now().add(const Duration(minutes: 5)),
      holdReleaseToken: 'release-token-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    ),
  );

  @override
  Future<bool> discardPending() async {
    discardCalled = true;
    state = const BookingSubmissionState.idle();
    return true;
  }
}

class _DraftBookingController extends BookingFlowController {
  bool clearCalled = false;

  @override
  BookingFlowState build() => const BookingFlowState(
    selection: BookingSelection(
      departmentId: 'department-1',
      doctorId: 'doctor-1',
      date: '2030-01-02',
      slotId: 'slot-1',
    ),
  );

  @override
  Future<void> clearSelection() async {
    clearCalled = true;
    state = const BookingFlowState();
  }
}

GoRouter _router() => GoRouter(
  initialLocation: '/profile',
  routes: [
    GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
    GoRoute(
      path: '/home',
      builder: (_, _) => const Scaffold(body: Text('Trang chủ khách')),
    ),
    GoRoute(
      path: '/booking/verify',
      builder: (_, _) => const Scaffold(body: Text('Màn xác thực lịch')),
    ),
  ],
);

Future<void> _scrollToLogout(WidgetTester tester) async {
  await tester.drag(find.byType(ListView), const Offset(0, -2000));
  await tester.pumpAndSettle();
  expect(find.byKey(const Key('profile-logout')), findsOneWidget);
}

void main() {
  testWidgets('logout requires confirmation and returns to guest home', (
    tester,
  ) async {
    final auth = _AuthenticatedController();
    final router = _router();
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(() => auth),
          bookingSubmissionControllerProvider.overrideWith(
            _IdleSubmissionController.new,
          ),
          bookingFlowControllerProvider.overrideWith(
            _DraftBookingController.new,
          ),
          patientProfileControllerProvider.overrideWith(
            _LoadedProfileController.new,
          ),
          pushNotificationsControllerProvider.overrideWith(
            _EnabledPushController.new,
          ),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('an@example.test'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Trung tâm hỗ trợ'),
      300,
      scrollable: find.byType(Scrollable),
    );
    expect(find.text('Đang bật'), findsOneWidget);
    expect(find.text('Trung tâm hỗ trợ'), findsOneWidget);

    await _scrollToLogout(tester);
    await tester.tap(find.byKey(const Key('profile-logout')));
    await tester.pumpAndSettle();
    expect(find.text('Đăng xuất khỏi thiết bị?'), findsOneWidget);

    await tester.tap(find.text('Ở lại'));
    await tester.pumpAndSettle();
    expect(auth.logoutCalls, 0);
    expect(find.byKey(const Key('profile-logout')), findsOneWidget);

    await _scrollToLogout(tester);
    await tester.tap(find.byKey(const Key('profile-logout')));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text('Đăng xuất'),
      ),
    );
    await tester.pumpAndSettle();

    expect(auth.logoutCalls, 1);
    expect(auth.state.status, AuthStatus.unauthenticated);
    expect(find.text('Trang chủ khách'), findsOneWidget);
    expect(find.text('Đã đăng xuất khỏi thiết bị này.'), findsOneWidget);
  });

  testWidgets('pending OTP must be resumed or explicitly discarded', (
    tester,
  ) async {
    final auth = _AuthenticatedController();
    final submission = _PendingSubmissionController();
    final booking = _DraftBookingController();
    final router = _router();
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(() => auth),
          bookingSubmissionControllerProvider.overrideWith(() => submission),
          bookingFlowControllerProvider.overrideWith(() => booking),
          patientProfileControllerProvider.overrideWith(
            _LoadedProfileController.new,
          ),
          pushNotificationsControllerProvider.overrideWith(
            _EnabledPushController.new,
          ),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    await _scrollToLogout(tester);
    await tester.tap(find.byKey(const Key('profile-logout')));
    await tester.pumpAndSettle();

    expect(find.text('Bạn còn lịch chờ xác thực'), findsOneWidget);
    expect(find.textContaining('HB-1001'), findsOneWidget);
    expect(find.text('Tiếp tục xác thực'), findsOneWidget);

    await tester.tap(find.text('Bỏ lịch và đăng xuất'));
    await tester.pumpAndSettle();

    expect(submission.discardCalled, isTrue);
    expect(booking.clearCalled, isTrue);
    expect(auth.logoutCalls, 1);
    expect(auth.state.status, AuthStatus.unauthenticated);
    expect(find.text('Trang chủ khách'), findsOneWidget);
  });
}
