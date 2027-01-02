import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_menu_widgets.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_summary_widgets.dart';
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

  testWidgets('mũi tên thẳng một cột; chỉ nhắc khi còn thiếu', (tester) async {
    tester.view.physicalSize = const Size(393, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    Future<void> pump(PatientProfile profile) => tester.pumpWidget(
      ProviderScope(
        overrides: [appLockControllerProvider.overrideWith(_FakeLock.new)],
        child: MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: ListView(
              children: [
                ProfileHeader(profile: profile, onTap: () {}),
                ProfileMenuGroups(
                  profile: profile,
                  pushState: const PushNotificationsState(
                    isCheckingPermission: false,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    await pump(
      const PatientProfile(
        id: 'p1',
        fullName: 'An',
        isEmailVerified: true,
        hasBhyt: true,
      ),
    );
    expect(find.text('Đã có 0/6 mục, bổ sung thêm'), findsOneWidget);
    expect(find.text('Thiếu mã thẻ, dị ứng và tiền sử'), findsOneWidget);
    final arrows = find.byIcon(Icons.chevron_right_outlined);
    final rights = {
      for (var i = 0; i < arrows.evaluate().length; i += 1)
        tester.getRect(arrows.at(i)).right.round(),
    };
    expect(arrows, findsNWidgets(6));
    expect(rights, hasLength(1));

    await pump(
      PatientProfile(
        id: 'p1',
        fullName: 'An',
        isEmailVerified: true,
        hasBhyt: false,
        dateOfBirth: '1990-01-01',
        gender: PatientGender.male,
        phone: '0900000000',
        cccd: '001',
        address: 'Số 1',
        allergies: 'Không có',
      ),
    );
    expect(find.text('Thông tin cá nhân'), findsOneWidget);
    expect(find.textContaining('bổ sung thêm'), findsNothing);
    expect(find.textContaining('Thiếu'), findsNothing);
  });
}
