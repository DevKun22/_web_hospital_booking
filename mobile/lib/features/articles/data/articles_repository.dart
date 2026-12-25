import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_detail.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';

class ArticlesRepository {
  ArticlesRepository(this._dio);

  final Dio _dio;

  /// Bài viết cho Trang chủ; số bài và việc bật/tắt do quản trị cấu hình, cùng nguồn với website.
  Future<List<ArticleSummary>> fetchLatest() => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/articles',
      queryParameters: {'placement': 'home'},
    );
    final data = requireDataMap(response.data);
    return _usable(data['items']);
  });

  /// Danh sách công khai theo trang, có lọc danh mục và tìm theo từ khóa (cùng API với website).
  Future<CatalogPage<ArticleSummary>> fetchPage({
    String? category,
    String? search,
    int page = 1,
    int limit = 12,
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/articles',
      queryParameters: {
        if (category != null && category.isNotEmpty) 'category': category,
        if (search != null && search.trim().isNotEmpty) 'q': search.trim(),
        'page': page,
        'limit': limit,
      },
      cancelToken: cancelToken,
    );
    final data = requireDataMap(response.data);
    final meta = data['pagination'] is Map
        ? Map<String, dynamic>.from(data['pagination'] as Map)
        : const <String, dynamic>{};
    return CatalogPage<ArticleSummary>(
      items: _usable(data['items']),
      page: jsonInt(meta['page'], fallback: page),
      limit: jsonInt(meta['limit'], fallback: limit),
      total: jsonInt(meta['total']),
      totalPages: jsonInt(meta['totalPages']),
    );
  });

  /// Các danh mục kèm số bài, để dựng chip lọc.
  Future<List<ArticleCategory>> fetchCategories() => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/articles',
      queryParameters: {'limit': 1},
    );
    final data = requireDataMap(response.data);
    return decodeJsonList(
      data['categories'],
      ArticleCategory.fromJson,
    ).where((item) => item.name.isNotEmpty).toList(growable: false);
  });

  Future<ArticleDetail> fetchBySlug(String slug) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/articles/${Uri.encodeComponent(slug)}',
    );
    return ArticleDetail.fromJson(requireDataMap(response.data));
  });

  List<ArticleSummary> _usable(Object? raw) =>
      decodeJsonList(raw, ArticleSummary.fromJson)
          .where((item) => item.slug.isNotEmpty && item.title.isNotEmpty)
          .toList(growable: false);
}
