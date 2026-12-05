import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/articles/application/latest_articles_provider.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_detail.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';
import 'package:hospital_booking_mobile/core/paging/paged_catalog_controller.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';

/// Bộ lọc danh sách kiến thức: danh mục (null là tất cả).
class ArticleCatalogFilter {
  const ArticleCatalogFilter({this.category});

  final String? category;

  @override
  bool operator ==(Object other) =>
      other is ArticleCatalogFilter && other.category == category;

  @override
  int get hashCode => category.hashCode;
}

typedef ArticleCatalogState =
    PagedCatalogState<ArticleSummary, ArticleCatalogFilter>;

final articleCatalogControllerProvider =
    NotifierProvider<ArticleCatalogController, ArticleCatalogState>(
      ArticleCatalogController.new,
    );

/// Danh sách Kiến thức sức khỏe theo trang, cùng cơ chế tải, hủy yêu cầu cũ và tự tải lại khi có mạng với các danh mục khác.
class ArticleCatalogController
    extends PagedCatalogController<ArticleSummary, ArticleCatalogFilter> {
  @override
  ArticleCatalogFilter get initialFilter => const ArticleCatalogFilter();

  @override
  String idOf(ArticleSummary item) => item.id;

  @override
  Future<CatalogPage<ArticleSummary>> fetchPage({
    required String query,
    required ArticleCatalogFilter filter,
    required int page,
    CancelToken? cancelToken,
  }) => ref
      .read(articlesRepositoryProvider)
      .fetchPage(
        category: filter.category,
        search: query,
        page: page,
        cancelToken: cancelToken,
      );
}

/// Danh mục kèm số bài cho dải chip; lỗi thì dải chip ẩn đi, danh sách vẫn dùng được.
final articleCategoriesProvider =
    FutureProvider.autoDispose<List<ArticleCategory>>(
      (ref) => reloadOnReconnect(
        ref,
        () => ref.watch(articlesRepositoryProvider).fetchCategories(),
      ),
    );

final articleDetailProvider = FutureProvider.autoDispose
    .family<ArticleDetail, String>(
      (ref, slug) => reloadOnReconnect(
        ref,
        () => ref.watch(articlesRepositoryProvider).fetchBySlug(slug),
      ),
    );
