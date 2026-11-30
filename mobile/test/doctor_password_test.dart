import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_auth_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_change_password_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_gate.dart';

class _Repository implements DoctorAuthRepository {
  bool mustChange = true;
  bool wrongCurrent = false;
  final changes = <String>[];

  DoctorUser get _user =>
      DoctorUser(id: 'u1', fullName: 'Bác sĩ', mustChangePassword: mustChange);

  @override
  Future<DoctorSession?> restoreSession() async => DoctorSession(
    accessToken: 'a',
    refreshToken: 'rrrrrrrrrrrrrrrrrrrrrrrr',
    user: _user,
  );

  @override
  Future<DoctorUser> fetchCurrentUser() async => _user;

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
    changes.add(newPassword);
    mustChange = false;
  }

  @override
  Future<void> logout() async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Widget _app(_Repository repository, Widget home) => ProviderScope(
  overrides: [doctorAuthRepositoryProvider.overrideWithValue(repository)],
  child: MaterialApp.router(
    theme: AppTheme.light,
    routerConfig: GoRouter(
      routes: [GoRoute(path: '/', builder: (_, _) => home)],
    ),
  ),
);

void main() {
  testWidgets(
    'tài khoản phải đổi mật khẩu bị giữ ở màn đặt mật khẩu mới, đổi xong vào được',
    (tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      final repository = _Repository();
      await tester.pumpWidget(
        _app(repository, const DoctorGate(child: Text('Nội dung bác sĩ'))),
      );
      await tester.pumpAndSettle();
      expect(find.text('Đặt mật khẩu mới'), findsOneWidget);
      expect(find.text('Nội dung bác sĩ'), findsNothing);

      await tester.enterText(
        find.byKey(const Key('password-current')),
        'MatKhauCu1',
      );
      await tester.enterText(find.byKey(const Key('password-new')), 'ngan');
      await tester.enterText(find.byKey(const Key('password-confirm')), 'ngan');
      await tester.tap(find.text('Lưu mật khẩu'));
      await tester.pumpAndSettle();
      expect(find.text('Mật khẩu mới tối thiểu 8 ký tự'), findsOneWidget);
      expect(repository.changes, isEmpty);

      await tester.enterText(
        find.byKey(const Key('password-new')),
        'MatKhauMoi123',
      );
      await tester.enterText(
        find.byKey(const Key('password-confirm')),
        'KhacNhau123',
      );
      await tester.tap(find.text('Lưu mật khẩu'));
      await tester.pumpAndSettle();
      expect(find.text('Hai mật khẩu chưa khớp'), findsOneWidget);

      await tester.enterText(
        find.byKey(const Key('password-confirm')),
        'MatKhauMoi123',
      );
      await tester.tap(find.text('Lưu mật khẩu'));
      await tester.pumpAndSettle();
      expect(repository.changes, ['MatKhauMoi123']);
      expect(find.text('Nội dung bác sĩ'), findsOneWidget);
    },
  );

  testWidgets('mật khẩu hiện tại sai thì báo lỗi và ở lại màn', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final repository = _Repository()..wrongCurrent = true;
    await tester.pumpWidget(
      _app(repository, const DoctorChangePasswordScreen()),
    );
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('password-current')),
      'SaiMatKhau1',
    );
    await tester.enterText(
      find.byKey(const Key('password-new')),
      'MatKhauMoi123',
    );
    await tester.enterText(
      find.byKey(const Key('password-confirm')),
      'MatKhauMoi123',
    );
    await tester.tap(find.text('Lưu mật khẩu'));
    await tester.pumpAndSettle();
    expect(find.text('Mật khẩu hiện tại không chính xác'), findsOneWidget);
    expect(repository.changes, isEmpty);
  });
}
