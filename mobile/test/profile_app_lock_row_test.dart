import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_menu_widgets.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';

class _FakeLock extends AppLockController {
  final requested = <bool>[];

  @override
  AppLockState build() =>
      const AppLockState(isChecking: false, supported: true);

  @override
  Future<bool> setEnabled(bool enabled) async {
    requested.add(enabled);
    state = state.copyWith(enabled: enabled);
    return true;
  }
}

void main() {
  testWidgets('Tài khoản có dòng bật tắt khóa ứng dụng thay cho màn Thẻ số', (
    tester,
  ) async {
    final lock = _FakeLock();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [appLockControllerProvider.overrideWith(() => lock)],
        child: MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: SingleChildScrollView(
              child: ProfileMenuGroups(
                profile: const PatientProfile(
                  id: 'p1',
                  fullName: 'An',
                  isEmailVerified: true,
                  hasBhyt: false,
                ),
                pushState: const PushNotificationsState(
                  isCheckingPermission: false,
                ),
              ),
            ),
          ),
        ),
      ),
    );
    expect(find.text('Thẻ số và bảo mật'), findsNothing);
    expect(find.text('Khóa bằng vân tay'), findsOneWidget);
    expect(
      tester.widget<Switch>(find.byKey(const Key('app-lock-switch'))).value,
      isFalse,
    );

    await tester.tap(find.byKey(const Key('profile-app-lock')));
    await tester.pump();
    expect(lock.requested, [true]);
    expect(
      tester.widget<Switch>(find.byKey(const Key('app-lock-switch'))).value,
      isTrue,
    );
  });
}
