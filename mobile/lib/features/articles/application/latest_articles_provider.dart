import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/articles/data/articles_repository.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';

final articlesRepositoryProvider = Provider<ArticlesRepository>(
  (ref) => ArticlesRepository(ref.watch(authDioProvider)),
);

/// Máy chủ bận hoặc vừa thức dậy thì thử lại tối đa 3 lần. Mất mạng không thử theo giờ: đã có [reloadOnReconnect].
Duration? _retryBusy(int attempt, Object error) {
  if (error is! ApiException || attempt >= 3) return null;
  final busy =
      error.kind == ApiErrorKind.server ||
      error.kind == ApiErrorKind.rateLimited;
  return busy ? Duration(seconds: 5 * (attempt + 1)) : null;
}

/// Bài viết mới nhất cho Trang chủ. Tải lỗi thì khối này tạm ẩn rồi tự tải lại.
final latestArticlesProvider = FutureProvider.autoDispose<List<ArticleSummary>>(
  (ref) => reloadOnReconnect(
    ref,
    () => ref.watch(articlesRepositoryProvider).fetchLatest(),
  ),
  retry: _retryBusy,
);
