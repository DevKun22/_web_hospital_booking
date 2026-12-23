import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/articles/application/latest_articles_provider.dart';
import 'package:hospital_booking_mobile/features/articles/data/articles_repository.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';

class _Flaky extends ArticlesRepository {
  _Flaky() : super(Dio());

  int calls = 0;

  @override
  Future<List<ArticleSummary>> fetchLatest({int limit = 3}) async {
    calls += 1;
    if (calls == 1) {
      throw const ApiException(kind: ApiErrorKind.network, message: 'Mất mạng');
    }
    return const [];
  }
}

void main() {
  test('tải bài viết hỏng vì mất mạng thì tự tải lại khi có mạng', () async {
    final repository = _Flaky();
    final container = ProviderContainer(
      overrides: [articlesRepositoryProvider.overrideWithValue(repository)],
    );
    addTearDown(container.dispose);
    container.listen(latestArticlesProvider, (_, _) {});
    await expectLater(
      container.read(latestArticlesProvider.future),
      throwsA(isA<ApiException>()),
    );

    final status = container.read(connectionStatusProvider.notifier);
    status.reportUnreachable();
    status.reportReachable();

    expect(await container.read(latestArticlesProvider.future), isEmpty);
    expect(repository.calls, 2);
  });
}
