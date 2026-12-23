import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/widgets/app_retry_button.dart';

void main() {
  testWidgets('retry button counts down before it can be pressed', (
    tester,
  ) async {
    var pressed = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppRetryButton(waitSeconds: 2, onPressed: () => pressed++),
        ),
      ),
    );
    expect(find.text('Thử lại (2)'), findsOneWidget);
    await tester.tap(find.text('Thử lại (2)'));
    expect(pressed, 0);
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Thử lại'));
    expect(pressed, 1);
  });
}
