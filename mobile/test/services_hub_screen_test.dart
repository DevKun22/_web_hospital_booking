import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/features/catalog/application/doctor_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/catalog/data/catalog_repository.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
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
    int? limit,
    CancelToken? cancelToken,
  }) async => _empty();

  @override
  Future<CatalogPage<CatalogDoctor>> fetchDoctors({
    String? search,
    String? departmentId,
    int page = 1,
    CancelToken? cancelToken,
  }) async => _empty();

  @override
  Future<CatalogPage<MedicalPackage>> fetchPackages({
    String? search,
    String? departmentId,
    bool? isPopular,
    bool? isBhytSupport,
    int page = 1,
    CancelToken? cancelToken,
  }) async => _empty();
}

void main() {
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
    expect(find.text('Tiện ích'), findsNothing);
    await tester.tap(find.text('Bác sĩ'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('doctor-catalog-search')), findsOneWidget);
    await tester.tap(find.text('Gói khám'));
    await tester.pumpAndSettle();
    expect(find.text('Chăm sóc chủ động'), findsNothing);
  });
}
