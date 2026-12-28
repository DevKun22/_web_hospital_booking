import 'dart:async';

import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/config/client_platform.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/session_refresh_coordinator.dart';
import 'package:hospital_booking_mobile/core/storage/token_storage.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';

/// Đăng nhập bác sĩ qua đường dashboard dành cho di động: mật khẩu rồi mã OTP gửi email, token trả trong nội dung phản hồi.
class DoctorAuthRepository {
  DoctorAuthRepository({
    required Dio authDio,
    required Dio doctorDio,
    required TokenStorage tokenStorage,
    required SessionRefreshCoordinator refreshCoordinator,
    Duration logoutRequestTimeout = const Duration(seconds: 3),
  }) : _authDio = authDio,
       _doctorDio = doctorDio,
       _tokenStorage = tokenStorage,
       _refreshCoordinator = refreshCoordinator,
       _logoutRequestTimeout = logoutRequestTimeout;

  final Dio _authDio;
  final Dio _doctorDio;
  final TokenStorage _tokenStorage;
  final SessionRefreshCoordinator _refreshCoordinator;
  final Duration _logoutRequestTimeout;

  Future<DoctorOtpChallenge> login(String email, String password) =>
      guardApi(() async {
        final response = await _authDio.post<dynamic>(
          '/auth/dashboard/mobile/login',
          data: {'email': email.trim().toLowerCase(), 'password': password},
        );
        return DoctorOtpChallenge.fromJson(requireDataMap(response.data));
      });

  Future<DoctorSession> verifyOtp({
    required String challengeId,
    required String otp,
  }) => guardApi(() async {
    final response = await _authDio.post<dynamic>(
      '/auth/dashboard/mobile/verify-otp',
      data: {
        'challengeId': challengeId,
        'otp': otp.trim(),
        'deviceId': await _tokenStorage.getOrCreateDeviceId(),
        'deviceName': clientDeviceName,
        'platform': clientPlatform,
      },
    );
    final session = DoctorSession.fromJson(requireDataMap(response.data));
    if (!session.isValid) {
      throw const ApiException(
        kind: ApiErrorKind.unknown,
        code: 'INVALID_AUTH_CONTRACT',
        message: 'Thông tin đăng nhập không hợp lệ.',
      );
    }
    await _refreshCoordinator.persist(
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    );
    return session;
  });

  /// Khôi phục phiên đã lưu (làm mới token); không có phiên thì trả null.
  Future<DoctorSession?> restoreSession() async {
    final refreshToken = await _tokenStorage.readRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return null;
    return DoctorSession.fromJson(
      (await _refreshCoordinator.refresh()).payload,
    );
  }

  /// Quyền của vai, lấy từ máy chủ để màn hình ẩn hay hiện chức năng theo cấu hình hiện tại của quản trị.
  Future<DoctorUser> fetchCurrentUser() => guardApi(() async {
    final response = await _doctorDio.get<dynamic>('/auth/dashboard/me');
    return DoctorUser.fromJson(requireDataMap(response.data));
  });

  /// Đổi mật khẩu: các phiên khác bị thu hồi, phiên hiện tại giữ nguyên. Máy chủ báo lỗi nếu mật khẩu hiện tại sai.
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) => guardApi(() async {
    await _doctorDio.post<dynamic>(
      '/auth/dashboard/change-password',
      data: {'currentPassword': currentPassword, 'newPassword': newPassword},
    );
  });

  /// Quên mật khẩu. Máy chủ trả lời như nhau dù email có tài khoản hay không.
  Future<({int expiresIn, int resendAfter})> requestPasswordReset(
    String email,
  ) => guardApi(() async {
    final data = requireDataMap(
      (await _authDio.post<dynamic>(
        '/auth/dashboard/password-reset',
        data: {'email': email.trim().toLowerCase()},
      )).data,
    );
    return (
      expiresIn: (data['expiresIn'] as num?)?.toInt() ?? 0,
      resendAfter: (data['resendAfterSeconds'] as num?)?.toInt() ?? 0,
    );
  });

  /// Nhập đúng mã thì nhận giấy phép ngắn hạn để đặt mật khẩu mới.
  Future<String> verifyPasswordReset(String email, String otp) =>
      guardApi(() async {
        final data = requireDataMap(
          (await _authDio.post<dynamic>(
            '/auth/dashboard/password-reset/verify',
            data: {'email': email.trim().toLowerCase(), 'otp': otp.trim()},
          )).data,
        );
        return data['resetToken'] as String? ?? '';
      });

  Future<void> completePasswordReset(String resetToken, String newPassword) =>
      guardApi(() async {
        await _authDio.post<dynamic>(
          '/auth/dashboard/password-reset/complete',
          data: {'resetToken': resetToken, 'newPassword': newPassword},
        );
      });

  Future<void> logout() async {
    final refreshToken = await _tokenStorage.readRefreshToken();
    try {
      if (refreshToken != null && refreshToken.length >= 20) {
        await _authDio
            .post<dynamic>(
              '/auth/dashboard/mobile/logout',
              data: {'refreshToken': refreshToken},
            )
            .timeout(_logoutRequestTimeout);
      }
    } on DioException catch (_) {
      // Đăng xuất trên máy vẫn phải xong khi máy chủ không phản hồi.
    } on TimeoutException catch (_) {
      // Như trên.
    } finally {
      await _refreshCoordinator.clear();
    }
  }
}
