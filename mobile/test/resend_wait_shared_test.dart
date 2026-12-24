import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_providers.dart';
import 'package:hospital_booking_mobile/features/auth/data/auth_repository.dart';
import 'package:hospital_booking_mobile/features/auth/domain/auth_session.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/login_panel.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_submission.dart';
import 'package:hospital_booking_mobile/features/legal/legal.dart';

class _Auth implements AuthRepository {
  @override
  Future<AuthSession?> restoreSession() async => null;

  @override
  Future<OtpChallenge> requestOtp(String email, {String? termsVersion}) async =>
      OtpChallenge.fromJson({
        'challengeId': 'c1',
        'expiresIn': 300,
        'resendAfterSeconds': 30,
      });

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('hai tab cùng ở bước nhập mã: đều phải chờ như nhau', (
    tester,
  ) async {
    final container = ProviderContainer(
      overrides: [
        authRepositoryProvider.overrideWithValue(_Auth()),
        legalDocumentsProvider.overrideWith(
          (ref) async => const LegalDocuments(),
        ),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: Column(children: [LoginPanel(), LoginPanel()]),
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    await container
        .read(authControllerProvider.notifier)
        .requestOtp('an@example.test');
    await tester.pump();

    expect(find.textContaining('Gửi lại mã sau'), findsNWidgets(2));
    expect(find.text('Gửi lại mã'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  test(
    'mở lại app khi đang chờ mã đặt lịch: đếm tiếp, không đếm lại từ đầu',
    () {
      final at = DateTime.now().add(const Duration(seconds: 20));
      final pending = PendingBooking.fromJson({
        'appointmentId': 'a1',
        'bookingCode': 'B1',
        'resendAfterSeconds': 60,
      }).copyWith(resendAvailableAt: at);

      final restored = PendingBooking.fromJson(pending.toSecureJson());

      expect(restored.resendAvailableAt, at);
    },
  );
}
