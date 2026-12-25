import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

/// Tình trạng kết nối tới máy chủ, suy ra từ chính các yêu cầu API (không thêm thư viện).
/// [restoredCount] tăng mỗi lần mạng trở lại để các màn đang lỗi tự tải lại.
class ConnectionState {
  const ConnectionState({this.online = true, this.restoredCount = 0});

  final bool online;
  final int restoredCount;
}

/// Lỗi do đường truyền (mất mạng, quá giờ), khác lỗi nghiệp vụ như hết phiên hay dữ liệu sai.
extension ApiExceptionConnection on ApiException {
  bool get isConnectionIssue =>
      kind == ApiErrorKind.network || kind == ApiErrorKind.timeout;
}

class ConnectionStatusNotifier extends Notifier<ConnectionState> {
  static const _backoff = [2, 3, 5, 8, 15];
  Timer? _timer;
  int _attempt = 0;
  bool _probing = false;

  @override
  ConnectionState build() {
    ref.onDispose(() => _timer?.cancel());
    return const ConnectionState();
  }

  /// Một yêu cầu tới máy chủ đã có phản hồi (kể cả lỗi nghiệp vụ): đường truyền ổn.
  void reportReachable() {
    _timer?.cancel();
    _attempt = 0;
    if (state.online) return;
    state = ConnectionState(restoredCount: state.restoredCount + 1);
  }

  /// Yêu cầu không tới được máy chủ: bật dải thông báo và thăm dò dần cho tới khi nối lại.
  void reportUnreachable() {
    if (state.online) {
      state = ConnectionState(
        online: false,
        restoredCount: state.restoredCount,
      );
    }
    _schedule();
  }

  void _schedule() {
    if (_timer?.isActive ?? false) return;
    final seconds = _backoff[_attempt.clamp(0, _backoff.length - 1)];
    _attempt++;
    _timer = Timer(Duration(seconds: seconds), probe);
  }

  /// Kiểm tra ngay (nút "Thử ngay" hoặc theo lịch lùi dần).
  Future<void> probe() async {
    if (_probing) return;
    _probing = true;
    _timer?.cancel();
    try {
      final base = Uri.parse(ref.read(appConfigProvider).apiBaseUrl);
      await ref
          .read(authDioProvider)
          .getUri<void>(
            base.replace(path: '/health', query: ''),
            options: Options(
              receiveTimeout: const Duration(seconds: 6),
              sendTimeout: const Duration(seconds: 6),
            ),
          );
      reportReachable();
    } on DioException catch (error) {
      final response = error.response;
      if (response != null && isServerReply(response)) {
        reportReachable();
      } else {
        _schedule();
      }
    } finally {
      _probing = false;
    }
  }
}

final connectionStatusProvider =
    NotifierProvider<ConnectionStatusNotifier, ConnectionState>(
      ConnectionStatusNotifier.new,
    );

/// Gọi trong `build` của một Notifier: lỗi đang hiện do đường truyền thì chạy [reload] khi mạng trở lại.
void reloadWhenRestored(
  Ref ref, {
  required ApiException? Function() error,
  required void Function() reload,
}) =>
    ref.listen(connectionStatusProvider.select((s) => s.restoredCount), (_, _) {
      if (error()?.isConnectionIssue ?? false) reload();
    });

/// Gọi trong provider tải dữ liệu: nếu lần tải hỏng vì đường truyền thì tự tải lại khi mạng trở lại.
Future<T> reloadOnReconnect<T>(Ref ref, Future<T> Function() load) async {
  try {
    return await load();
  } on ApiException catch (error) {
    if (error.isConnectionIssue && ref.mounted) {
      ref.listen(
        connectionStatusProvider.select((s) => s.restoredCount),
        (_, _) => ref.invalidateSelf(),
      );
    }
    rethrow;
  }
}
