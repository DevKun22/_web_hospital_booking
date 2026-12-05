import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';

/// Chỉ nhận đường dẫn nội bộ làm điểm quay lại sau đăng nhập; chặn địa chỉ ngoài và vòng lặp về màn đăng nhập.
String? safeReturnLocation(String? value) {
  if (value == null || !value.startsWith('/') || value.startsWith('//')) {
    return null;
  }

  final uri = Uri.tryParse(value);
  if (uri == null || uri.hasAuthority) return null;
  if (uri.path == '/login') return null;
  return uri.toString();
}

String loginLocation(String returnTo) =>
    Uri(path: '/login', queryParameters: {'from': returnTo}).toString();

/// Đường dẫn thuộc khu vực riêng của bác sĩ (`/doctor` hoặc `/doctor/...`),
/// phân biệt với danh mục công khai `/doctors` và `/doctors/:doctorId`.
bool isDoctorAreaLocation(String location) =>
    location == '/doctor' || location.startsWith('/doctor/');

/// Khu vực bác sĩ (`/doctor...`) có phiên riêng: chưa đăng nhập thì về màn đăng nhập bác sĩ, đã đăng nhập thì rời màn đó vào Hôm nay.
/// Bác sĩ đã đăng nhập mà mở trang chủ người khám thì chuyển thẳng vào khu vực bác sĩ.
String? resolveDoctorRedirect({
  required DoctorAuthStatus doctorStatus,
  required AuthStatus patientStatus,
  required String location,
}) {
  final inDoctorArea = isDoctorAreaLocation(location);
  final signedIn = doctorStatus == DoctorAuthStatus.authenticated;
  if (inDoctorArea) {
    if (location == '/doctor/login') return signedIn ? '/doctor' : null;
    // Đang khôi phục phiên hoặc chưa có mạng: giữ nguyên, màn hình tự báo.
    if (doctorStatus == DoctorAuthStatus.bootstrapping ||
        doctorStatus == DoctorAuthStatus.offline) {
      return null;
    }
    return signedIn ? null : '/doctor/login';
  }
  if (location == '/home' &&
      signedIn &&
      patientStatus != AuthStatus.authenticated) {
    return '/doctor';
  }
  return null;
}

/// Định tuyến chỉ lo luồng đăng nhập. Màn cần tài khoản tự mời đăng nhập tại chỗ (xem `AuthGate`), nên không còn
/// chuyển hướng theo từng loại đường dẫn hay màn khởi động.
String? resolveAppRedirect({
  required AuthStatus authStatus,
  required String location,
  String? returnTo,
}) {
  final normalizedReturnTo = safeReturnLocation(returnTo);
  // Nhập email và nhập mã cùng nằm trên màn /login (hoặc ngay trong màn cần tài khoản),
  // nên chỉ còn một việc: đăng nhập xong thì rời /login về nơi đã định.
  if (authStatus == AuthStatus.authenticated && location == '/login') {
    return normalizedReturnTo ?? '/home';
  }
  return null;
}
