import 'package:dio/dio.dart';

enum ApiErrorKind {
  validation,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  rateLimited,
  timeout,
  network,
  server,
  unknown,
}

/// Phản hồi lỗi có đúng do máy chủ của hệ thống gửi không. Máy chủ luôn trả JSON; trang lỗi dạng khác và mã 502-504
/// là của tầng trung gian khi máy chủ đang ngủ, đang khởi động hoặc bị chặn, nên coi như chưa kết nối được.
bool isServerReply(Response<dynamic> response) {
  final type = response.headers.value(Headers.contentTypeHeader);
  if (response.data is Map || (type?.contains('json') ?? false)) return true;
  return type == null && !const {502, 503, 504}.contains(response.statusCode);
}

class FieldError {
  const FieldError({required this.field, required this.message});

  factory FieldError.fromJson(Map<String, dynamic> json) => FieldError(
    field: json['field']?.toString() ?? '',
    message: json['message']?.toString() ?? 'Dữ liệu không hợp lệ',
  );

  final String field;
  final String message;
}

class ApiException implements Exception {
  const ApiException({
    required this.kind,
    required this.message,
    this.code,
    this.requestId,
    this.statusCode,
    this.errors = const [],
    this.retryAfterSeconds,
    this.attemptsLeft,
  });

  factory ApiException.fromDio(DioException error) {
    final statusCode = error.response?.statusCode;
    final body = error.response?.data;
    final json = body is Map
        ? Map<String, dynamic>.from(body)
        : const <String, dynamic>{};
    final rawErrors = json['errors'];
    final errors = rawErrors is List
        ? rawErrors
              .whereType<Map>()
              .map(
                (item) => FieldError.fromJson(Map<String, dynamic>.from(item)),
              )
              .toList(growable: false)
        : const <FieldError>[];

    final isTimeout = {
      DioExceptionType.connectionTimeout,
      DioExceptionType.sendTimeout,
      DioExceptionType.receiveTimeout,
    }.contains(error.type);
    final response = error.response;
    final notReady = response != null && !isServerReply(response);
    final isNetwork =
        notReady ||
        {
              DioExceptionType.connectionError,
              DioExceptionType.unknown,
            }.contains(error.type) &&
            response == null;

    final kind = isTimeout
        ? ApiErrorKind.timeout
        : isNetwork
        ? ApiErrorKind.network
        : switch (statusCode) {
            400 => ApiErrorKind.validation,
            401 => ApiErrorKind.unauthorized,
            403 => ApiErrorKind.forbidden,
            404 => ApiErrorKind.notFound,
            409 => ApiErrorKind.conflict,
            410 => ApiErrorKind.conflict,
            422 => ApiErrorKind.validation,
            429 => ApiErrorKind.rateLimited,
            int value when value >= 500 => ApiErrorKind.server,
            _ => ApiErrorKind.unknown,
          };

    return ApiException(
      kind: kind,
      statusCode: statusCode,
      code: json['code']?.toString(),
      requestId: json['requestId']?.toString(),
      errors: errors,
      retryAfterSeconds: switch (json['retryAfterSeconds']) {
        final num value when value > 0 => value.ceil(),
        _ => null,
      },
      attemptsLeft: switch (json['attemptsLeft']) {
        final num value when value >= 0 => value.toInt(),
        _ => null,
      },
      message:
          json['message']?.toString() ??
          switch (kind) {
            ApiErrorKind.timeout => 'Kết nối quá thời gian. Vui lòng thử lại.',
            ApiErrorKind.network when notReady =>
              'Máy chủ chưa sẵn sàng. Vui lòng đợi trong giây lát.',
            ApiErrorKind.network =>
              'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.',
            ApiErrorKind.server => 'Hệ thống đang bận. Vui lòng thử lại sau.',
            ApiErrorKind.rateLimited =>
              'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
            _ => 'Đã xảy ra lỗi. Vui lòng thử lại.',
          },
    );
  }

  final ApiErrorKind kind;
  final String message;
  final String? code;
  final String? requestId;
  final int? statusCode;
  final List<FieldError> errors;

  /// Số giây máy chủ yêu cầu chờ trước khi thử lại (vd. gửi lại OTP); null khi không có.
  final int? retryAfterSeconds;

  /// Số lần thử còn lại trước khi bị khóa tạm (đăng nhập, nhập mã); null khi máy chủ không báo.
  final int? attemptsLeft;

  bool get invalidatesSession =>
      kind == ApiErrorKind.unauthorized ||
      code == 'REFRESH_TOKEN_REUSE' ||
      code == 'SESSION_REVOKED' ||
      code == 'SESSION_EXPIRED';

  @override
  String toString() => 'ApiException($code, $message, requestId: $requestId)';
}
