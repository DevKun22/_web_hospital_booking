import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';

void main() {
  testWidgets('biểu tượng Kun lấy cỡ theo ô chứa như một biểu tượng thường', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Center(
            child: AppIconTile(
              glyph: KunMark(),
              tint: (background: Colors.white, foreground: Colors.blue),
              size: AppTileSize.lg,
            ),
          ),
        ),
      ),
    );

    expect(
      tester.getSize(find.byType(KunMark)),
      Size.square(AppTileSize.lg.icon),
    );
  });
}
