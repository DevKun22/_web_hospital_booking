import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_providers.dart';
import 'package:hospital_booking_mobile/features/auth/data/auth_repository.dart';
import 'package:hospital_booking_mobile/features/auth/domain/auth_session.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/login_panel.dart';
import 'package:hospital_booking_mobile/features/legal/legal.dart';

/// Máy chủ giả đòi đồng ý điều khoản "v1" cho mọi lần gửi mã, kể cả gửi lại.
class _Auth implements AuthRepository {
  final versions = <String?>[];

  @override
  Future<AuthSession?> restoreSession() async => null;

  @override
  Future<OtpChallenge> requestOtp(String email, {String? termsVersion}) async {
    versions.add(termsVersion);
    if (termsVersion != 'v1') {
      throw const ApiException(
        kind: ApiErrorKind.validation,
        code: 'TERMS_REQUIRED',
        message: 'Vui lòng đọc và đồng ý Điều khoản sử dụng.',
      );
    }
    return OtpChallenge(
      challengeId: 'c${versions.length}',
      expiresAt: DateTime.now().add(const Duration(minutes: 5)),
      maskedTarget: 'a***@example.test',
      resendAfterSeconds: 0,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('gửi lại mã vẫn kèm điều khoản đã đồng ý ở bước email', (
    tester,
  ) async {
    final auth = _Auth();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(auth),
          legalDocumentsProvider.overrideWith((ref) async {
            await Future<void>.delayed(const Duration(milliseconds: 50));
            return const LegalDocuments(
              terms: LegalDocument(title: 'Đ', body: 'Nội dung', version: 'v1'),
            );
          }),
        ],
        child: const MaterialApp(
          home: Scaffold(body: SingleChildScrollView(child: LoginPanel())),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    await tester.enterText(find.byType(TextFormField), 'an@example.test');
    await tester.tap(find.byKey(const ValueKey('terms-consent-checkbox')));
    await tester.pump();
    await tester.tap(find.text('Gửi mã'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Nhập mã 6 số'), findsOneWidget);
    // Ở bước nhập mã một lúc rồi mới bấm gửi lại.
    await tester.pump(const Duration(seconds: 2));
    await tester.ensureVisible(find.text('Gửi lại mã'));
    await tester.tap(find.text('Gửi lại mã'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(auth.versions, ['v1', 'v1']);
    expect(find.textContaining('Vui lòng đọc và đồng ý'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
}
