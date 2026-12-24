import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_floating_button.dart';

void main() {
  double opacity(WidgetTester tester) =>
      tester.widget<AnimatedOpacity>(find.byType(AnimatedOpacity)).opacity;

  Widget host({required bool quiet, VoidCallback? onTap}) => MaterialApp(
    theme: AppTheme.light,
    home: Scaffold(
      body: Align(
        alignment: Alignment.bottomRight,
        child: KunFloatingButton(quiet: quiet, onTap: onTap ?? () {}),
      ),
    ),
  );

  testWidgets('chữ nhắc nổi lên rồi tự ẩn, chạm nút thì mở Kun', (
    tester,
  ) async {
    var taps = 0;
    await tester.pumpWidget(host(quiet: false, onTap: () => taps++));
    expect(opacity(tester), 0);

    await tester.pump(KunFloatingButton.firstDelay);
    expect(opacity(tester), 1);
    await tester.tap(find.text(KunFloatingButton.hint));
    expect(taps, 1);

    await tester.pump(KunFloatingButton.visibleFor);
    expect(opacity(tester), 0);
  });

  testWidgets('vòng sóng phát theo đợt rồi nghỉ', (tester) async {
    await tester.pumpWidget(host(quiet: true));
    expect(tester.hasRunningAnimations, isFalse);

    await tester.pump(KunFloatingButton.waveEvery);
    await tester.pump(const Duration(milliseconds: 100));
    expect(tester.hasRunningAnimations, isTrue);

    await tester.pump(KunFloatingButton.waveDuration);
    await tester.pump();
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets(
    'nép mép: chỉ lộ một mẩu nhỏ, lúc nhắc mới trượt ra rồi thu lại',
    (tester) async {
      var taps = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: Align(
              alignment: Alignment.bottomRight,
              child: KunFloatingButton(docked: true, onTap: () => taps++),
            ),
          ),
        ),
      );
      double width() => tester.getSize(find.byType(KunFloatingButton)).width;
      // Ô lối tắt ngoài cùng cách mép 29 điểm ở màn rộng 360.
      expect(width(), lessThanOrEqualTo(28));
      await tester.tap(find.byType(KunFloatingButton));
      expect(taps, 1);

      await tester.pump(KunFloatingButton.firstDelay);
      await tester.pump(const Duration(seconds: 1));
      expect(find.text(KunFloatingButton.hint), findsOneWidget);
      expect(width(), greaterThan(100));

      await tester.pump(KunFloatingButton.visibleFor);
      await tester.pump(const Duration(seconds: 1));
      expect(width(), lessThanOrEqualTo(28));
    },
  );

  testWidgets('đang cuộn thì không hiện chữ nhắc', (tester) async {
    await tester.pumpWidget(host(quiet: true));
    await tester.pump(KunFloatingButton.firstDelay);
    expect(opacity(tester), 0);
  });
}
