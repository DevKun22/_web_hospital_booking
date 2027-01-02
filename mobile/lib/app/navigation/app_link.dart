import 'package:hospital_booking_mobile/app/navigation/main_navigation_destination.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';

/// Đường dẫn trong app của liên kết do trang web gửi sang (`devkuncare://app/...`); null khi không phải liên kết đó
/// hoặc trỏ tới một tab của thanh dưới (tab phải chuyển chứ không mở chồng).
String? appLinkLocation(Uri uri) {
  if (uri.scheme != AppBrand.linkScheme || uri.host != AppBrand.linkHost) {
    return null;
  }
  if (uri.path.isEmpty ||
      uri.path == '/' ||
      MainNavigationBranch.values.any((branch) => branch.path == uri.path)) {
    return null;
  }
  return uri.hasQuery ? '${uri.path}?${uri.query}' : uri.path;
}
