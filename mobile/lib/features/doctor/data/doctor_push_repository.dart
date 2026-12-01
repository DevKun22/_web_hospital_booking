import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';

/// Đăng ký thiết bị nhận push của phiên bác sĩ (`/auth/dashboard/mobile/push-token`). Token gắn vào phiên đang đăng nhập,
/// nên đăng xuất hoặc hết phiên là máy chủ ngừng gửi.
class DoctorPushRepository {
  DoctorPushRepository(this._dio);

  final Dio _dio;

  Future<void> register({
    required String token,
    required String platform,
    String? appVersion,
  }) => guardApi(() async {
    await _dio.post<dynamic>(
      '/auth/dashboard/mobile/push-token',
      data: {
        'pushToken': token,
        'platform': platform,
        if (appVersion != null && appVersion.trim().isNotEmpty)
          'appVersion': appVersion.trim(),
      },
    );
  });

  Future<void> disable() => guardApi(() async {
    await _dio.delete<dynamic>('/auth/dashboard/mobile/push-token');
  });
}
