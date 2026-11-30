import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/catalog/application/paged_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_page.dart';

/// Danh mục giả: trang 2 lặp lại mục cuối của trang 1 (danh mục vừa có mục mới chen lên đầu giữa hai lần tải).
class _ShiftingCatalog extends PagedCatalogController<String, int> {
  @override
  int get initialFilter => 0;

  @override
  String idOf(String item) => item;

  @override
  Future<CatalogPage<String>> fetchPage({
    required String query,
    required int filter,
    required int page,
    CancelToken? cancelToken,
  }) async => CatalogPage(
    items: page == 1 ? const ['a', 'b'] : const ['b', 'c'],
    page: page,
    limit: 2,
    total: 3,
    totalPages: 2,
  );
}

/// Ghi lại mã hủy của từng lần tải để kiểm tra yêu cầu cũ bị hủy.
class _SlowCatalog extends PagedCatalogController<String, int> {
  final tokens = <CancelToken?>[];

  @override
  int get initialFilter => 0;

  @override
  String idOf(String item) => item;

  @override
  Future<CatalogPage<String>> fetchPage({
    required String query,
    required int filter,
    required int page,
    CancelToken? cancelToken,
  }) async {
    tokens.add(cancelToken);
    return CatalogPage(
      items: [query],
      page: 1,
      limit: 1,
      total: 1,
      totalPages: 1,
    );
  }
}

final _provider =
    NotifierProvider<_ShiftingCatalog, PagedCatalogState<String, int>>(
      _ShiftingCatalog.new,
    );

void main() {
  test('tải thêm không hiện một mục hai lần', () async {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final controller = container.read(_provider.notifier);

    await controller.load();
    await controller.loadMore();

    expect(container.read(_provider).items, ['a', 'b', 'c']);
  });

  test('đổi tìm kiếm thì hủy yêu cầu cũ và chỉ giữ kết quả mới', () async {
    final slowProvider =
        NotifierProvider<_SlowCatalog, PagedCatalogState<String, int>>(
          _SlowCatalog.new,
        );
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final controller = container.read(slowProvider.notifier);

    final first = controller.load(query: 'tim');
    final second = controller.load(query: 'tim mach');
    await Future.wait([first, second]);

    expect(controller.tokens, hasLength(2));
    expect(controller.tokens.first!.isCancelled, isTrue);
    expect(controller.tokens.last!.isCancelled, isFalse);
    expect(container.read(slowProvider).items, ['tim mach']);
  });
}
