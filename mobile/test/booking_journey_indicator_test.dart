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
}
