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
  }) async => _empty();

  @override
  Future<CatalogPage<CatalogDoctor>> fetchDoctors({
    String? search,
    String? departmentId,
    int page = 1,
    int limit = 10,
  }) async => _empty();

  @override
  Future<CatalogPage<MedicalPackage>> fetchPackages({
    String? search,
    String? departmentId,
    bool? isPopular,
    bool? isBhytSupport,
    int page = 1,
    int limit = 10,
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
  testWidgets('groups appear as tabs and each tab lists its services', (
    tester,
  ) async {
    await _pump(tester);
    expect(find.text('Đặt lịch ngay'), findsOneWidget);
    expect(find.text('Hóa đơn'), findsNothing);

    await tester.tap(find.text('Hồ sơ của tôi'));
    await tester.pumpAndSettle();
    expect(find.text('Hóa đơn'), findsOneWidget);
    expect(find.text('Đặt lịch ngay'), findsNothing);
  });

  testWidgets('search filters services across every group', (tester) async {
    await _pump(tester);
    await tester.enterText(find.byKey(const Key('services-search')), 'hóa');
    await tester.pumpAndSettle();
    expect(find.text('Hóa đơn'), findsOneWidget);
    // Chỉ còn nhãn của bộ chọn; ô lối tắt "Bác sĩ" đã bị lọc mất.
    expect(find.text('Bác sĩ'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('services-search')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.text('Không có dịch vụ phù hợp'), findsOneWidget);
  });

  testWidgets('tapping a service opens its screen', (tester) async {
    await _pump(tester);
    await tester.tap(find.text('Bác sĩ').last);
    await tester.pumpAndSettle();
    expect(find.text('Danh sách bác sĩ'), findsOneWidget);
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
