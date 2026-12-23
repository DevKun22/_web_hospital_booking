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
  testWidgets('hỏi thông báo rồi vân tay, bỏ qua thì không hỏi lại', (
    tester,
  ) async {
    final preferences = MemoryAppPreferences();
    Widget app(Key key) => ProviderScope(
      key: key,
      overrides: [
        appPreferencesProvider.overrideWithValue(preferences),
        pushNotificationsControllerProvider.overrideWith(_OffPush.new),
        appLockControllerProvider.overrideWith(_OffLock.new),
        localAuthenticationGatewayProvider.overrideWithValue(_Supported()),
      ],
      child: MaterialApp(
        theme: AppTheme.light,
        home: const Scaffold(body: HomeSetupPrompts()),
      ),
    );

    await tester.pumpWidget(app(const ValueKey('first')));
    await tester.pumpAndSettle();
    expect(find.text('Nhận nhắc lịch khám'), findsOneWidget);

    await tester.tap(find.byKey(const Key('setup-later')));
    await tester.pumpAndSettle();
    expect(find.text('Mở app bằng vân tay'), findsOneWidget);

    await tester.tap(find.byKey(const Key('setup-later')));
    await tester.pumpAndSettle();
    expect(find.text('Mở app bằng vân tay'), findsNothing);
    expect(preferences.setupPromptsDismissed, isNotNull);

    await tester.pumpWidget(app(const ValueKey('second')));
    await tester.pumpAndSettle();
    expect(find.text('Nhận nhắc lịch khám'), findsNothing);
  });
}
