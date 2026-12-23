import 'package:hospital_booking_mobile/features/home/application/setup_prompts_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/storage/app_preferences.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_setup_prompts.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';

class _OffPush extends PushNotificationsController {
  @override
  PushNotificationsState build() =>
      const PushNotificationsState(isCheckingPermission: false);
}

class _OffLock extends AppLockController {
  @override
  AppLockState build() => const AppLockState(isChecking: false);
}

class _Supported implements LocalAuthenticationGateway {
  @override
  Future<bool> isSupported() async => true;

  @override
  Future<bool> authenticate() async => true;
}

void main() {
  testWidgets('mỗi lần hỏi một thứ, cách nhau 30 phút, mỗi thứ tối đa 3 lần', (
    tester,
  ) async {
    final preferences = MemoryAppPreferences();
    var now = DateTime(2026, 12, 23, 8);
    var launch = 0;
    Future<void> open() async {
      await tester.pumpWidget(
        ProviderScope(
          key: ValueKey(launch++),
          overrides: [
            appPreferencesProvider.overrideWithValue(preferences),
            pushNotificationsControllerProvider.overrideWith(_OffPush.new),
            appLockControllerProvider.overrideWith(_OffLock.new),
            localAuthenticationGatewayProvider.overrideWithValue(_Supported()),
            setupClockProvider.overrideWithValue(() => now),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const Scaffold(body: HomeSetupPrompts()),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    Future<void> later() async {
      await tester.tap(find.byKey(const Key('setup-later')));
      await tester.pumpAndSettle();
    }

    await open();
    expect(find.text('Nhận nhắc lịch khám'), findsOneWidget);
    await later();
    expect(find.byKey(const Key('setup-later')), findsNothing);

    now = now.add(const Duration(minutes: 29));
    await open();
    expect(find.byKey(const Key('setup-later')), findsNothing);

    now = now.add(const Duration(minutes: 1));
    await open();
    expect(find.text('Mở app bằng vân tay'), findsOneWidget);
    await later();

    for (var i = 0; i < 4; i += 1) {
      now = now.add(const Duration(minutes: 30));
      await open();
      await later();
    }
    now = now.add(const Duration(minutes: 30));
    await open();
    expect(find.byKey(const Key('setup-later')), findsNothing);
    expect(preferences.setupAsks, {'notifications': 3, 'lock': 3});
  });
}
