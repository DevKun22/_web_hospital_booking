import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/config/app_config.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

class _Server implements HttpClientAdapter {
  int status = 429;
  String type = 'text/html';
  Object body = '<html>Performing security verification</html>';

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    body is String ? body as String : jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: [type],
    },
  );

  @override
  void close({bool force = false}) {}
}

void main() {
  late _Server server;
  late ProviderContainer container;

  setUp(() {
    server = _Server();
    container = ProviderContainer(
      retry: (_, _) => null,
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            enableNetworkLogs: false,
          ),
        ),
      ],
    );
    container.read(authDioProvider).httpClientAdapter = server;
    addTearDown(container.dispose);
  });

  Future<Object?> load(Ref ref) => reloadOnReconnect(ref, () async {
    try {
      final dio = ref.read(authDioProvider);
      return (await dio.get<dynamic>('/articles')).data;
    } on DioException catch (error) {
      throw ApiException.fromDio(error);
    }
  });

  test(
    'máy chủ đang khởi động trả trang lỗi thì chưa coi là có mạng; sẵn sàng thì dữ liệu tự tải lại',
    () async {
      final provider = FutureProvider<Object?>(load);
      final sub = container.listen(provider, (_, _) {});
      addTearDown(sub.close);
      await expectLater(
        container.read(provider.future),
        throwsA(
          isA<ApiException>().having(
            (e) => e.isConnectionIssue,
            'lỗi kết nối',
            isTrue,
          ),
        ),
      );
      expect(container.read(connectionStatusProvider).online, isFalse);

      // Thăm dò khi máy chủ vẫn chưa sẵn sàng: giữ trạng thái mất kết nối để hỏi tiếp.
      await container.read(connectionStatusProvider.notifier).probe();
      expect(container.read(connectionStatusProvider).online, isFalse);

      server
        ..status = 200
        ..type = 'application/json'
        ..body = {'ok': true};
      await container.read(connectionStatusProvider.notifier).probe();
      expect(container.read(connectionStatusProvider).online, isTrue);
      expect(await container.read(provider.future), {'ok': true});
    },
  );

  test('máy chủ từ chối vì thao tác quá nhanh vẫn là đã kết nối', () async {
    server
      ..type = 'application/json'
      ..body = {'message': 'Chậm lại', 'retryAfterSeconds': 5};
    final provider = FutureProvider<Object?>(load);
    final sub = container.listen(provider, (_, _) {});
    addTearDown(sub.close);
    await expectLater(
      container.read(provider.future),
      throwsA(
        isA<ApiException>().having(
          (e) => e.kind,
          'loại lỗi',
          ApiErrorKind.rateLimited,
        ),
      ),
    );
    expect(container.read(connectionStatusProvider).online, isTrue);
  });
}
