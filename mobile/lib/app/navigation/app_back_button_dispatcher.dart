import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/router/route_guard.dart';

/// Quy tắc lùi chung cho mọi màn: còn màn phía sau thì về màn đó, không còn thì về trang chủ của khu vực đang dùng.
/// Chỉ lùi ở trang chủ mới thoát ứng dụng, nên màn mở từ thông báo hay đường dẫn không làm thoát đột ngột.
class AppBackButtonDispatcher extends RootBackButtonDispatcher {
  AppBackButtonDispatcher(this._router);

  final GoRouter _router;

  @override
  Future<bool> didPopRoute() async {
    if (await super.didPopRoute()) return true;
    final location = _router.routerDelegate.currentConfiguration.uri.path;
    final home = isDoctorAreaLocation(location) ? '/doctor' : '/home';
    if (location == home) return false;
    _router.go(home);
    return true;
  }
}
