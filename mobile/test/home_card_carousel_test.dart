import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

Widget _host() => MaterialApp(
  theme: AppTheme.light,
  home: Scaffold(
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        HomeCardCarousel(
          cards: [
            for (final name in ['A', 'B', 'C'])
              HomeMediaCard(
                image: const ColoredBox(color: Colors.blue),
                title: 'Thẻ $name',
                onTap: () {},
              ),
          ],
        ),
      ],
    ),
  ),
);

void main() {
  testWidgets('dải thẻ tự chuyển sang thẻ kế sau vài giây và quay lại đầu', (
    tester,
  ) async {
    await tester.pumpWidget(_host());
    expect(find.text('Thẻ A'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    final pager = tester.widget<PageView>(find.byType(PageView));
    expect(pager.controller!.page, closeTo(1, 0.01));

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(pager.controller!.page, closeTo(0, 0.01));
  });

  testWidgets('chạm vào dải thì tạm dừng tự chuyển', (tester) async {
    await tester.pumpWidget(_host());
    final gesture = await tester.startGesture(
      tester.getCenter(find.text('Thẻ A')),
    );
    await gesture.up();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    final pager = tester.widget<PageView>(find.byType(PageView));
    expect(pager.controller!.page, closeTo(0, 0.01));
    await tester.pump(const Duration(seconds: 10));
  });
}
