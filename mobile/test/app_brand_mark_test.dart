import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/widgets/app_brand_mark.dart';

String? _assetOf(WidgetTester tester) {
  final provider = tester.widget<Image>(find.byType(Image)).image;
  // Ảnh có cacheWidth nên được bọc trong ResizeImage.
  final source = provider is ResizeImage ? provider.imageProvider : provider;
  return (source as AssetImage).assetName;
}

void main() {
  testWidgets('brand mark keeps its requested size and accessible label', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: Center(child: AppBrandMark(size: 64))),
      ),
    );

    expect(find.bySemanticsLabel('DevKunCare'), findsOneWidget);
    expect(tester.getSize(find.byType(AppBrandLogo)), const Size.square(64));
  });

  testWidgets('logo keeps its aspect ratio from height or from width', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              AppBrandLogo(key: Key('h'), height: 36),
              AppBrandLogo(
                key: Key('f'),
                variant: AppBrandLogoVariant.full,
                width: 214,
              ),
            ],
          ),
        ),
      ),
    );

    final horizontal = tester.getSize(find.byKey(const Key('h')));
    expect(horizontal.height, 36);
    expect(horizontal.width, closeTo(36 * 631 / 120, 0.01));
    final full = tester.getSize(find.byKey(const Key('f')));
    expect(full.width, 214);
    expect(full.height, closeTo(214 * 258 / 428, 0.01));
  });

  testWidgets('logo uses the white asset on dark theme and on dark surfaces', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(brightness: Brightness.light),
        home: const Scaffold(body: AppBrandLogo(height: 32)),
      ),
    );
    expect(_assetOf(tester), 'assets/brand/logo-horizontal.png');

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(brightness: Brightness.dark),
        home: const Scaffold(body: AppBrandLogo(height: 32)),
      ),
    );
    // Chuyển giao diện có hoạt ảnh ngắn của AnimatedTheme.
    await tester.pumpAndSettle();
    expect(_assetOf(tester), 'assets/brand/logo-light.png');

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(brightness: Brightness.light),
        home: const Scaffold(body: AppBrandMark(size: 40, onDark: true)),
      ),
    );
    expect(_assetOf(tester), 'assets/brand/logo-icon-light.png');
  });
}
