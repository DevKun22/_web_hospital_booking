import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  factory AuthSession.fromJson(Map<String, dynamic> json) => AuthSession(
    accessToken: json['accessToken']?.toString() ?? '',
    refreshToken: json['refreshToken']?.toString() ?? '',
    user: PatientUser.fromJson(
      Map<String, dynamic>.from(json['user'] as Map? ?? const {}),
    ),
  );

  final String accessToken;
  final String refreshToken;
  final PatientUser user;

  bool get isValid =>
      accessToken.isNotEmpty && refreshToken.isNotEmpty && user.id.isNotEmpty;
}

class OtpChallenge {
  const OtpChallenge({
    required this.challengeId,
    required this.expiresAt,
    this.deliveryStatus,
    this.debugOtp,
    this.maskedTarget,
    this.resendAvailableAt,
  });

  // Hạn mã tính từ `expiresIn` (số giây) cộng giờ của máy lúc nhận: giờ máy lệch với máy chủ vẫn đếm ngược đúng.
  factory OtpChallenge.fromJson(Map<String, dynamic> json) => OtpChallenge(
    challengeId: json['challengeId']?.toString() ?? '',
    expiresAt: switch (json['expiresIn']) {
      final num seconds when seconds > 0 => DateTime.now().add(
        Duration(seconds: seconds.toInt()),
      ),
      _ =>
        DateTime.tryParse(json['expiresAt']?.toString() ?? '')?.toLocal() ??
            DateTime.now().add(const Duration(minutes: 5)),
    },
    deliveryStatus: json['deliveryStatus']?.toString(),
    debugOtp: json['debugOtp']?.toString(),
    maskedTarget: json['maskedTarget']?.toString(),
    resendAvailableAt: DateTime.now().add(
      Duration(seconds: (json['resendAfterSeconds'] as num?)?.toInt() ?? 60),
    ),
  );

  final String challengeId;
  final DateTime expiresAt;

  /// Từ lúc này mới gửi lại được mã. Nằm cùng mã nên mọi tab đang mở bước nhập mã đếm ngược giống nhau.
  final DateTime? resendAvailableAt;
  final String? deliveryStatus;
  final String? debugOtp;

  /// Địa chỉ nhận mã đã che bớt, ví dụ `ng***@gmail.com`.
  final String? maskedTarget;

  OtpChallenge withResendAvailableAt(DateTime value) => OtpChallenge(
    challengeId: challengeId,
    expiresAt: expiresAt,
    deliveryStatus: deliveryStatus,
    debugOtp: debugOtp,
    maskedTarget: maskedTarget,
    resendAvailableAt: value,
  );
}
