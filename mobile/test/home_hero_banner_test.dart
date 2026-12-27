import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_hero_carousel.dart';

Future<void> _pump(
  WidgetTester tester,
  List<HomeBanner> banners, {
  double width = 360,
  double textScale = 1,
}) async {
  tester.view.physicalSize = Size(width, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  Widget screen(String name) => Scaffold(body: Text('man $name'));
  final router = GoRouter(
    initialLocation: '/home',
    routes: [
      GoRoute(
        path: '/home',
        builder: (_, _) => Scaffold(
          body: ListView(children: [HomeHeroCarousel(banners: banners)]),
        ),
      ),
      for (final name in [
        'booking',
        'packages',
        'doctors',
        'departments',
        'articles',
      ])
        GoRoute(path: '/$name', builder: (_, _) => screen(name)),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    MaterialApp.router(
      routerConfig: router,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          textScaler: TextScaler.linear(textScale),
          disableAnimations: true,
        ),
        child: child!,
      ),
    ),
  );
}

void main() {
  for (final (link, label, screen) in [
    ('/goi-kham', 'Xem gói khám', 'packages'),
    ('/bac-si', 'Xem bác sĩ', 'doctors'),
    ('/chuyen-khoa', 'Xem chuyên khoa', 'departments'),
    ('/kien-thuc', 'Xem bài viết', 'articles'),
    ('/dat-lich', 'Đặt lịch', 'booking'),
  ]) {
    testWidgets('banner $link: nút mở đúng màn $screen', (tester) async {
      await _pump(tester, [
        HomeBanner(id: 'b', title: 'Banner', linkUrl: link, linkLabel: label),
      ]);
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(find.text('man $screen'), findsOneWidget);
    });
  }

  testWidgets('bấm vào ảnh cũng mở trang; ảnh đủ khung 16:9', (tester) async {
    await _pump(tester, const [
      HomeBanner(
        id: 'b',
        title: 'Banner',
        image: 'https://example.test/a.jpg',
        linkUrl: '/goi-kham',
        linkLabel: 'Xem gói khám',
      ),
    ]);
    final image = tester.getSize(find.byType(Image));
    expect(image.width, 360);
    expect(image.width / image.height, closeTo(16 / 9, 0.01));
    await tester.tapAt(tester.getCenter(find.byType(Image)));
    await tester.pumpAndSettle();
    expect(find.text('man packages'), findsOneWidget);
  });

  testWidgets('banner không gắn trang: không có nút', (tester) async {
    await _pump(tester, const [HomeBanner(id: 'b', title: 'Chỉ thông báo')]);
    expect(find.byType(FilledButton), findsNothing);
  });

  testWidgets('chưa cài banner: hiện lời mời đặt lịch', (tester) async {
    await _pump(tester, const []);
    expect(find.text('Đặt lịch khám trực tuyến'), findsOneWidget);
    expect(find.text('Đặt lịch'), findsOneWidget);
  });

  for (final (width, scale) in [
    (320.0, 1.0),
    (360.0, 1.0),
    (360.0, 1.2),
    (360.0, 1.3),
    (360.0, 2.0),
    (800.0, 1.0),
    (800.0, 2.0),
  ]) {
    testWidgets(
      'tiêu đề và mô tả dài nhất không tràn khung: rộng $width, chữ x$scale',
      (tester) async {
        await _pump(
          tester,
          [
            HomeBanner(
              id: 'b',
              title: 'Gói khám sức khỏe ' * 3,
              subtitle: 'Chọn chuyên khoa, bác sĩ và khung giờ phù hợp. ' * 2,
              image: 'https://example.test/a.jpg',
              linkUrl: '/chuyen-khoa',
              linkLabel: 'Xem chuyên khoa',
            ),
          ],
          width: width,
          textScale: scale,
        );
        expect(tester.takeException(), isNull);
        expect(find.text('Xem chuyên khoa'), findsOneWidget);
      },
    );
  }
}
