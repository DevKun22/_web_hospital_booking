import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Bác sĩ đang đăng nhập (tài khoản dashboard, vai DOCTOR) cùng các quyền của vai.
class DoctorUser {
  const DoctorUser({
    required this.id,
    required this.fullName,
    this.email,
    this.avatar,
    this.mustChangePassword = false,
    this.permissions = const {},
  });

  factory DoctorUser.fromJson(Map<String, dynamic> json) => DoctorUser(
    id: jsonString(json['id']),
    fullName: jsonString(json['fullName']).isEmpty
        ? 'Bác sĩ'
        : jsonString(json['fullName']),
    email: jsonNullableString(json['email']),
    avatar: jsonNullableString(json['avatar']),
    mustChangePassword: json['mustChangePassword'] == true,
    permissions: _permissions(json['permissions']),
  );

  final String id;
  final String fullName;
  final String? email;
  final String? avatar;

  /// Tài khoản do quản trị tạo hoặc đặt lại: phải đổi mật khẩu (trên web) trước khi dùng các chức năng khác.
  final bool mustChangePassword;

  /// Quyền của vai, ví dụ `schedule.lock`: màn nào cần quyền thì kiểm tra ở đây trước khi hiện nút.
  final Set<String> permissions;

  bool can(String permission) => permissions.contains(permission);

  DoctorUser withPermissions(Set<String> value) => DoctorUser(
    id: id,
    fullName: fullName,
    email: email,
    avatar: avatar,
    mustChangePassword: mustChangePassword,
    permissions: value,
  );
}

Set<String> _permissions(Object? raw) {
  if (raw is List) {
    return {
      for (final item in raw)
        if (item is String && item.isNotEmpty) item,
    };
  }
  return const {};
}

/// Phiên đăng nhập của bác sĩ: cặp token và thông tin người dùng.
class DoctorSession {
  const DoctorSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  factory DoctorSession.fromJson(Map<String, dynamic> json) => DoctorSession(
    accessToken: jsonString(json['accessToken']),
    refreshToken: jsonString(json['refreshToken']),
    user: DoctorUser.fromJson(jsonMap(json['user'])),
  );

  final String accessToken;
  final String refreshToken;
  final DoctorUser user;

  bool get isValid =>
      accessToken.isNotEmpty && refreshToken.isNotEmpty && user.id.isNotEmpty;
}

/// Bước đầu của đăng nhập: mật khẩu đúng, mã xác thực đã gửi tới email (đã che bớt).
class DoctorOtpChallenge {
  const DoctorOtpChallenge({
    required this.challengeId,
    required this.expiresAt,
    this.maskedTarget,
    this.debugOtp,
  });

  factory DoctorOtpChallenge.fromJson(
    Map<String, dynamic> json,
  ) => DoctorOtpChallenge(
    challengeId: jsonString(json['challengeId']),
    // Hạn tính từ số giây còn lại cộng giờ máy lúc nhận, để giờ máy lệch vẫn đếm đúng.
    expiresAt: DateTime.now().add(
      Duration(
        seconds: switch (json['otpExpiresIn']) {
          final num seconds when seconds > 0 => seconds.toInt(),
          _ => 300,
        },
      ),
    ),
    maskedTarget: jsonNullableString(json['otpTarget']),
    debugOtp: jsonNullableString(json['debugOtp']),
  );

  final String challengeId;
  final DateTime expiresAt;
  final String? maskedTarget;
  final String? debugOtp;
}
