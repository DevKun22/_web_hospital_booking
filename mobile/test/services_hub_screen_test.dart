import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/features/catalog/application/doctor_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/catalog/data/catalog_repository.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_page.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';
import 'package:hospital_booking_mobile/features/services/presentation/services_hub_screen.dart';

class _EmptyCatalog extends CatalogRepository {
  _EmptyCatalog() : super(Dio());

  CatalogPage<T> _empty<T>() => CatalogPage<T>(
    items: const [],
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  );

  @override
  Future<CatalogPage<CatalogDepartment>> fetchDepartmentCatalog({
    String? search,
    bool availableOnly = false,
    bool alphabetical = false,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async => _empty();

  @override
  Future<CatalogPage<CatalogDoctor>> fetchDoctors({
    String? search,
    String? departmentId,
    int page = 1,
    int limit = 10,
    CancelToken? cancelToken,
  }) async => _empty();

  @override
  Future<CatalogPage<MedicalPackage>> fetchPackages({
    String? search,
    String? departmentId,
    bool? isPopular,
    bool? isBhytSupport,
    int page = 1,
    int limit = 10,
    CancelToken? cancelToken,
  }) async => _empty();
}

Future<GoRouter> _pump(WidgetTester tester) async {
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (_, _) => const ServicesHubScreen()),
      GoRoute(
        path: '/doctors',
        builder: (_, _) => const Text('Danh sách bác sĩ'),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [catalogRepositoryProvider.overrideWithValue(_EmptyCatalog())],
      child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
    ),
  );
  await tester.pump();
  await tester.tap(find.text('Tiện ích'));
  await tester.pumpAndSettle();
  return router;
}

void main() {
  testWidgets('tiện ích chỉ còn lối tắt chung, mục cá nhân ở tab Tài khoản', (
    tester,
  ) async {
    await _pump(tester);
    for (final label in ['Đặt lịch ngay', 'Kiến thức', 'Hỏi Kun', 'Hỗ trợ']) {
      expect(find.text(label), findsOneWidget, reason: label);
    }
    for (final label in [
      'Hóa đơn',
      'Đơn thuốc',
      'Kết quả khám',
      'Người thân',
    ]) {
      expect(find.text(label), findsNothing, reason: label);
    }
  });

  testWidgets('tìm tiện ích lọc theo tên', (tester) async {
    await _pump(tester);
    await tester.enterText(find.byKey(const Key('services-search')), 'hỗ');
    await tester.pumpAndSettle();
    expect(find.text('Hỗ trợ'), findsOneWidget);
    expect(find.text('Kiến thức'), findsNothing);

    await tester.enterText(find.byKey(const Key('services-search')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.text('Không có tiện ích phù hợp'), findsOneWidget);
  });

  testWidgets('chạm một tiện ích mở màn của nó', (tester) async {
    final router = GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => const ServicesHubScreen()),
        GoRoute(path: '/support', builder: (_, _) => const Text('Trung tâm')),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          catalogRepositoryProvider.overrideWithValue(_EmptyCatalog()),
        ],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
      ),
    );
    await tester.pump();
    await tester.tap(find.text('Tiện ích'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hỗ trợ'));
    await tester.pumpAndSettle();
    expect(find.text('Trung tâm'), findsOneWidget);
  });

  testWidgets('bộ chọn nhúng danh mục chuyên khoa, bác sĩ, gói khám', (
    tester,
  ) async {
    final router = GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => const ServicesHubScreen()),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          catalogRepositoryProvider.overrideWithValue(_EmptyCatalog()),
        ],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('department-search')), findsOneWidget);
    await tester.tap(find.text('Bác sĩ'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('doctor-catalog-search')), findsOneWidget);
    await tester.tap(find.text('Gói khám'));
    await tester.pumpAndSettle();
    expect(find.text('Chăm sóc chủ động'), findsNothing);
  });
}
