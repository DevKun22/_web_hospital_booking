import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_auth_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_forgot_password_screen.dart';

class _Repository implements DoctorAuthRepository {
  bool expired = false;
  String? changedTo;

  @override
  Future<({int expiresIn, int resendAfter})> requestPasswordReset(
    String email,
  ) async => (expiresIn: 300, resendAfter: 60);

  @override
  Future<String> verifyPasswordReset(String email, String otp) async {
    if (otp != '417082') {
      throw const ApiException(
        kind: ApiErrorKind.validation,
        statusCode: 400,
        code: 'PASSWORD_RESET_CODE_INVALID',
        message: 'Mã không đúng, đã hết hạn hoặc đã dùng.',
      );
    }
    return 'giay-phep';
  }

  @override
  Future<void> completePasswordReset(String token, String newPassword) async {
    if (expired) {
      throw const ApiException(
        kind: ApiErrorKind.validation,
        statusCode: 400,
        code: 'PASSWORD_RESET_EXPIRED',
        message: 'Lượt đặt lại đã hết hạn hoặc đã dùng. Hãy lấy mã mới.',
      );
    }
    changedTo = newPassword;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _open(
  WidgetTester tester,
  _Repository repository, {
  double textScale = 1,
}) async {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [doctorAuthRepositoryProvider.overrideWithValue(repository)],
      child: MaterialApp.router(
        theme: AppTheme.light,
        routerConfig: GoRouter(
          routes: [
            GoRoute(
              path: '/',
              builder: (_, _) => const DoctorForgotPasswordScreen(),
            ),
            GoRoute(
              path: '/doctor/login',
              builder: (_, _) => const Scaffold(body: Text('Màn đăng nhập')),
            ),
          ],
        ),
      ),
    ),
  );
  await tester.enterText(find.byKey(const Key('reset-email')), 'bacsi@coso.vn');
  await tester.tap(find.text('Gửi mã'));
  await tester.pump(const Duration(milliseconds: 400));
}

/// Chữ lớn thì nút nằm dưới màn: cuộn tới rồi bấm như người dùng.
Future<void> _tap(WidgetTester tester, String label) async {
  await tester.scrollUntilVisible(
    find.text(label),
    120,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.tap(find.text(label));
}

Future<void> _code(WidgetTester tester, String code) async {
  await tester.enterText(find.byType(EditableText).first, code);
  await tester.pump();
  await _tap(tester, 'Tiếp tục');
  await tester.pump(const Duration(milliseconds: 400));
}

Future<void> _password(WidgetTester tester, String next, String again) async {
  await tester.enterText(find.byKey(const Key('reset-new')), next);
  await tester.enterText(find.byKey(const Key('reset-confirm')), again);
  await _tap(tester, 'Đổi mật khẩu');
  await tester.pump(const Duration(milliseconds: 600));
  await tester.pump(const Duration(milliseconds: 600));
}

void main() {
  testWidgets(
    'nhập email, mã, mật khẩu mới rồi về màn đăng nhập; mã sai được báo rõ',
    (tester) async {
      final repository = _Repository();
      await _open(tester, repository, textScale: 1.5);
      expect(find.textContaining('Gửi lại mã sau'), findsOneWidget);
      await _code(tester, '000000');
      expect(find.textContaining('Mã không đúng'), findsOneWidget);
      await _code(tester, '417082');
      await _password(tester, 'mat-khau-moi', 'khac-nhau-roi');
      expect(find.text('Hai mật khẩu chưa khớp'), findsOneWidget);
      expect(repository.changedTo, isNull);
      await _password(tester, 'mat-khau-moi', 'mat-khau-moi');
      expect(repository.changedTo, 'mat-khau-moi');
      expect(find.text('Màn đăng nhập'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pump(const Duration(seconds: 6));
    },
  );

  testWidgets('lượt đặt lại hết hạn thì quay về bước lấy mã mới', (
    tester,
  ) async {
    final repository = _Repository()..expired = true;
    await _open(tester, repository);
    await _code(tester, '417082');
    await _password(tester, 'mat-khau-moi', 'mat-khau-moi');
    expect(find.textContaining('Hãy lấy mã mới'), findsOneWidget);
    expect(find.text('Gửi mã'), findsOneWidget);
  });
}
