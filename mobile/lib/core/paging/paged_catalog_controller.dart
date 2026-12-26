import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';

/// Trạng thái một danh mục tải theo trang từ máy chủ (bác sĩ, gói khám, chuyên khoa).
/// [F] là bộ lọc riêng của từng danh mục, so sánh được bằng `==`; tìm kiếm và phân trang dùng chung.
class PagedCatalogState<T, F> {
  const PagedCatalogState({
    required this.filter,
    this.items = const [],
    this.query = '',
    this.error,
    this.page = 0,
    this.total = 0,
    this.totalPages = 0,
    this.pageSize = 0,
    this.isLoading = false,
    this.isLoadingMore = false,
  });

  final List<T> items;
  final String query;
  final F filter;
  final ApiException? error;
  final int page;
  final int total;
  final int totalPages;

  /// Số mục mỗi lần tải, do máy chủ quyết định theo cài đặt của quản trị.
  final int pageSize;
  final bool isLoading;
  final bool isLoadingMore;

  bool get hasMore => page < totalPages;

  /// Số mục chưa tải; trang cuối đã tải thì không còn, dù có mục trùng bị bỏ.
  int get remaining => hasMore ? total - items.length : 0;

  PagedCatalogState<T, F> copyWith({
    List<T>? items,
    String? query,
    F? filter,
    ApiException? error,
    bool clearError = false,
    int? page,
    int? total,
    int? totalPages,
    int? pageSize,
    bool? isLoading,
    bool? isLoadingMore,
  }) => PagedCatalogState<T, F>(
    items: items ?? this.items,
    query: query ?? this.query,
    filter: filter ?? this.filter,
    error: clearError ? null : error ?? this.error,
    page: page ?? this.page,
    total: total ?? this.total,
    totalPages: totalPages ?? this.totalPages,
    pageSize: pageSize ?? this.pageSize,
    isLoading: isLoading ?? this.isLoading,
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
  );
}

/// Tải trang đầu khi đổi tìm kiếm hoặc bộ lọc, nối trang kế khi cuộn gần cuối.
/// Mỗi yêu cầu có số phiên bản: phản hồi của lần gõ cũ về muộn bị bỏ, không ghi đè kết quả mới.
abstract class PagedCatalogController<T, F>
    extends Notifier<PagedCatalogState<T, F>> {
  int _requestVersion = 0;
  CancelToken? _cancelToken;

  /// Hủy yêu cầu đang bay và lấy mã hủy cho yêu cầu mới: đổi tìm kiếm hay bộ lọc không để yêu cầu cũ chạy tới cùng.
  CancelToken _newCancelToken() {
    _cancelToken?.cancel();
    return _cancelToken = CancelToken();
  }

  F get initialFilter;

  /// Khóa của một mục, để bỏ mục trùng khi danh mục thay đổi giữa hai lần tải trang.
  String idOf(T item);

  Future<CatalogPage<T>> fetchPage({
    required String query,
    required F filter,
    required int page,
    CancelToken? cancelToken,
  });

  @override
  PagedCatalogState<T, F> build() {
    ref.onDispose(() => _cancelToken?.cancel());
    // Mạng trở lại: danh mục đang lỗi vì đường truyền tự tải lại, không cần kéo hay bấm.
    ref.listen(connectionStatusProvider.select((s) => s.restoredCount), (_, _) {
      if (state.error?.isConnectionIssue ?? false) {
        state.items.isEmpty || state.page == 0 ? load() : loadMore();
      }
    });
    return PagedCatalogState<T, F>(filter: initialFilter);
  }

  Future<void> load({String? query, F? filter}) async {
    final nextQuery = (query ?? state.query).trim();
    final nextFilter = filter ?? state.filter;
    final requestVersion = ++_requestVersion;
    final cancelToken = _newCancelToken();
    // Đổi bộ lọc thì mục cũ không thuộc cách xem mới: bỏ ngay để hiện khung chờ, không để người dùng đọc nhầm.
    // Làm mới và gõ tìm kiếm vẫn giữ danh sách đang xem.
    final switched = nextFilter != state.filter;
    state = state.copyWith(
      items: switched ? <T>[] : null,
      page: switched ? 0 : null,
      total: switched ? 0 : null,
      totalPages: switched ? 0 : null,
      query: nextQuery,
      filter: nextFilter,
      clearError: true,
      isLoading: true,
      isLoadingMore: false,
    );
    try {
      final result = await fetchPage(
        query: nextQuery,
        filter: nextFilter,
        page: 1,
        cancelToken: cancelToken,
      );
      if (requestVersion != _requestVersion) return;
      state = state.copyWith(
        items: result.items,
        page: result.page,
        total: result.total,
        totalPages: result.totalPages,
        pageSize: result.limit,
        isLoading: false,
      );
    } on ApiException catch (error) {
      if (requestVersion != _requestVersion) return;
      state = state.copyWith(error: error, isLoading: false);
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.hasMore) return;
    final requestVersion = ++_requestVersion;
    final cancelToken = _newCancelToken();
    state = state.copyWith(isLoadingMore: true, clearError: true);
    try {
      final result = await fetchPage(
        query: state.query,
        filter: state.filter,
        page: state.page + 1,
        cancelToken: cancelToken,
      );
      if (requestVersion != _requestVersion) return;
      state = state.copyWith(
        items: {
          for (final item in state.items) idOf(item): item,
          for (final item in result.items) idOf(item): item,
        }.values.toList(growable: false),
        page: result.page,
        total: result.total,
        totalPages: result.totalPages,
        pageSize: result.limit,
        isLoadingMore: false,
      );
    } on ApiException catch (error) {
      if (requestVersion != _requestVersion) return;
      state = state.copyWith(error: error, isLoadingMore: false);
    }
  }

  void dismissError() => state = state.copyWith(clearError: true);
}
