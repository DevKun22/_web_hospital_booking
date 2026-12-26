import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_quick_links.dart';

Future<void> _open(WidgetTester tester, {double textScale = 1}) async {
  tester.view.physicalSize = const Size(360, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => const Scaffold(body: HomeServiceCard()),
      ),
      GoRoute(path: '/support', builder: (_, _) => const Text('Trung tâm')),
    ],
  );
  await tester.pumpWidget(
    MaterialApp.router(
      theme: AppTheme.light,
      routerConfig: router,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(textScale)),
        child: child!,
      ),
    ),
  );
  await tester.tap(find.byKey(const Key('home-link-utilities')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('chip Tiện ích mở bảng ngay trên trang chủ, đóng thì ở lại', (
    tester,
  ) async {
    await _open(tester);
    for (final label in [
      'Đặt lịch ngay',
      'Kiến thức',
      'Hỏi Kun',
      'Hỗ trợ',
      'Điều khoản sử dụng',
      'Chính sách bảo mật',
    ]) {
      expect(find.text(label), findsOneWidget, reason: label);
    }
    // Mục cá nhân nằm ở tab Tài khoản.
    expect(find.text('Hóa đơn'), findsNothing);

    await tester.tap(find.byTooltip('Đóng'));
    await tester.pumpAndSettle();
    expect(find.text('Hỏi Kun'), findsNothing);
    expect(find.byKey(const Key('home-link-utilities')), findsOneWidget);
  });

  testWidgets('chạm một tiện ích thì đóng bảng và mở màn của nó', (
    tester,
  ) async {
    await _open(tester);
    await tester.tap(find.text('Hỗ trợ'));
    await tester.pumpAndSettle();
    expect(find.text('Trung tâm'), findsOneWidget);
    expect(find.text('Hỏi Kun'), findsNothing);
  });

  testWidgets('bảng không vỡ ở cỡ chữ lớn', (tester) async {
    await _open(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    expect(find.text('Hỏi Kun'), findsOneWidget);
  });
}
