import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_quick_links.dart';
import 'package:hospital_booking_mobile/features/support/application/main_facility.dart';
import 'package:hospital_booking_mobile/features/support/application/support_action_launcher.dart';

class _Home extends HomeContentController {
  @override
  HomeContentState build() => HomeContentState(
    content: HomeContent(
      banners: const [],
      departments: const [],
      doctors: const [],
      packages: const [],
      faqs: const [],
      siteSettings: const HomeSiteSettings(
        hotline: '1900 1234',
        mapUrl: 'https://maps.example/dia-chi-cu',
      ),
      fetchedAt: DateTime(2030),
    ),
  );
}

class _Launcher implements SupportActionLauncher, HospitalLocationLauncher {
  final calls = <String>[];
  final maps = <(String?, String?)>[];

  @override
  Future<bool> openPhoneDialer(String phoneNumber) async {
    calls.add(phoneNumber);
    return true;
  }

  @override
  Future<bool> openLocation({String? mapUrl, String? address}) async {
    maps.add((mapUrl, address));
    return true;
  }
}

Future<_Launcher> _open(
  WidgetTester tester, {
  double textScale = 1,
  bool facilityFails = false,
}) async {
  final launcher = _Launcher();
  tester.view.physicalSize = const Size(360, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => const Scaffold(body: HomeServiceCard()),
      ),
      GoRoute(path: '/faq', builder: (_, _) => const Text('Màn hỏi đáp')),
      GoRoute(
        path: '/profile/health',
        builder: (_, _) => const Text('Màn sức khỏe'),
      ),
      GoRoute(path: '/terms', builder: (_, _) => const Text('Màn điều khoản')),
      GoRoute(path: '/privacy', builder: (_, _) => const Text('Màn bảo mật')),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        homeContentControllerProvider.overrideWith(_Home.new),
        supportActionLauncherProvider.overrideWithValue(launcher),
        hospitalLocationLauncherProvider.overrideWithValue(launcher),
        mainFacilityProvider.overrideWith(
          (ref) async => facilityFails
              ? throw Exception('mất mạng')
              : const MainFacility(
                  address: '475A Điện Biên Phủ',
                  mapUrl: 'https://maps.example/475a',
                ),
        ),
      ],
      child: MaterialApp.router(
        theme: AppTheme.light,
        routerConfig: router,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
      ),
    ),
  );
  await tester.tap(find.byKey(const Key('home-link-utilities')));
  await tester.pumpAndSettle();
  return launcher;
}

void main() {
  testWidgets('chip Tiện ích mở bảng ngay trên trang chủ, đóng thì ở lại', (
    tester,
  ) async {
    await _open(tester);
    for (final label in [
      'Chỉ đường',
      'Gọi tổng đài',
      'Câu hỏi thường gặp',
      'Bảo hiểm và sức khỏe',
      'Điều khoản sử dụng',
      'Chính sách bảo mật',
    ]) {
      expect(find.text(label), findsOneWidget, reason: label);
    }
    // Việc trang chủ, thanh dưới đã có thì không lặp lại.
    for (final label in ['Đặt lịch ngay', 'Kiến thức', 'Hỏi Kun', 'Hóa đơn']) {
      expect(find.text(label), findsNothing, reason: label);
    }

    expect(tester.getRect(find.byTooltip('Đóng')).right, greaterThan(330));
    await tester.tap(find.byTooltip('Đóng'));
    await tester.pumpAndSettle();
    expect(find.text('Chỉ đường'), findsNothing);
    expect(find.byKey(const Key('home-link-utilities')), findsOneWidget);
  });

  testWidgets('Chỉ đường mở theo cơ sở khám, không theo liên kết cũ', (
    tester,
  ) async {
    final launcher = await _open(tester);
    await tester.tap(find.text('Chỉ đường'));
    await tester.pumpAndSettle();
    expect(launcher.maps, [
      ('https://maps.example/475a', '475A Điện Biên Phủ'),
    ]);
    expect(find.text('Gọi tổng đài'), findsNothing);
  });

  testWidgets('chưa tải được cơ sở khám thì dùng thông tin chung', (
    tester,
  ) async {
    final launcher = await _open(tester, facilityFails: true);
    await tester.tap(find.text('Chỉ đường'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    expect(launcher.maps.single.$1, 'https://maps.example/dia-chi-cu');
  });

  testWidgets('Gọi tổng đài hỏi lại trước khi mở trình gọi', (tester) async {
    final launcher = await _open(tester);
    await tester.tap(find.text('Gọi tổng đài'));
    await tester.pumpAndSettle();
    expect(find.text('Gọi tổng đài?'), findsOneWidget);
    expect(launcher.calls, isEmpty);
    await tester.tap(find.text('Mở trình gọi'));
    await tester.pumpAndSettle();
    expect(launcher.calls, ['1900 1234']);
  });

  for (final (label, screen) in [
    ('Câu hỏi thường gặp', 'Màn hỏi đáp'),
    ('Bảo hiểm và sức khỏe', 'Màn sức khỏe'),
    ('Điều khoản sử dụng', 'Màn điều khoản'),
    ('Chính sách bảo mật', 'Màn bảo mật'),
  ]) {
    testWidgets('$label mở ngay trong app', (tester) async {
      await _open(tester);
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(find.text(screen), findsOneWidget);
    });
  }

  testWidgets('bảng không vỡ ở cỡ chữ lớn', (tester) async {
    await _open(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    expect(find.text('Chỉ đường'), findsOneWidget);
  });
}
