import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_journey_indicator.dart';

void main() {
  testWidgets('booking journey exposes the current step to accessibility', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: BookingJourneyIndicator(currentStep: 2)),
      ),
    );

    expect(find.text('Dịch vụ'), findsOneWidget);
    expect(find.text('Thời gian'), findsOneWidget);
    expect(find.text('Thông tin'), findsOneWidget);
    expect(find.text('Xác thực'), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp('Bước 3 trên 4: Thông tin')),
      findsOneWidget,
    );
    semantics.dispose();
  });

  testWidgets('người đã đăng nhập thấy bước cuối là Hoàn tất, không có OTP', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: BookingJourneyIndicator(
            currentStep: 3,
            finalStepLabel: 'Hoàn tất',
          ),
        ),
      ),
    );
    expect(find.text('Hoàn tất'), findsOneWidget);
    expect(find.text('Xác thực'), findsNothing);
    expect(
      find.bySemanticsLabel(RegExp('Bước 4 trên 4: Hoàn tất')),
      findsOneWidget,
    );
  });

  testWidgets('vào bước mới thì dấu tích của bước trước hiện dần', (
    tester,
  ) async {
    Widget host({required bool reduced}) => MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduced),
        child: Scaffold(
          body: BookingJourneyIndicator(key: ValueKey(reduced), currentStep: 1),
        ),
      ),
    );
    await tester.pumpWidget(host(reduced: false));
    expect(find.byIcon(Icons.check_outlined), findsNothing);
    // Mốc mới gợn sóng một lần rồi thôi, nên hoạt ảnh tự kết thúc.
    await tester.pump(const Duration(milliseconds: 700));
    expect(tester.hasRunningAnimations, isTrue);
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.check_outlined), findsOneWidget);

    // Máy bật giảm chuyển động: hiện ngay, không chạy.
    await tester.pumpWidget(host(reduced: true));
    expect(find.byIcon(Icons.check_outlined), findsOneWidget);
    expect(tester.hasRunningAnimations, isFalse);
  });
}
