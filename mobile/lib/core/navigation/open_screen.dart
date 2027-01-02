import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

/// Tham số chỉ nói màn được mở từ thông báo nào, không đổi nội dung màn.
const _originParameters = {'origin', 'notificationType', 'notificationAt'};

String _identityOf(Uri uri) {
  final query = [
    for (final entry in uri.queryParameters.entries)
      if (!_originParameters.contains(entry.key)) '${entry.key}=${entry.value}',
  ]..sort();
  return '${uri.path}?${query.join('&')}';
}

Uri _uriOf(RouteMatchBase match) => match is ImperativeRouteMatch
    ? match.matches.uri
    : Uri.parse(match.matchedLocation);

/// Quy tắc mở màn từ thông báo, từ trang thanh toán và từ các nút liên kết qua lại: mỗi màn chỉ nằm một lần trong chồng màn.
/// Đang ở đúng màn thì giữ nguyên, màn nằm phía sau thì quay về nó, chưa có thì mở chồng lên.
/// Màn đang giữ nội dung chưa lưu không bị đóng: gặp nó thì mở chồng lên như thường.
void openScreen(GoRouter router, String location) {
  final target = _identityOf(Uri.parse(location));
  final matches = router.routerDelegate.currentConfiguration.matches;
  final at = matches.lastIndexWhere(
    (match) => _identityOf(_uriOf(match)) == target,
  );
  if (at >= 0 && _returnTo(router, matches[at], matches.length - 1 - at)) {
    return;
  }
  unawaited(router.push<void>(location));
}

/// Đóng [above] màn nằm trên [match], kể cả bảng đang mở trên các màn đó. Trả về false khi có màn không cho đóng.
bool _returnTo(GoRouter router, RouteMatchBase match, int above) {
  if (above == 0) return true;
  final navigator = router.routerDelegate.navigatorKey.currentState;
  if (navigator == null) return false;
  while (true) {
    late Route<Object?> top;
    navigator.popUntil((route) {
      top = route;
      return true;
    });
    final page = top.settings;
    if (page is Page<Object?> && page.key == match.pageKey) return true;
    if (top.isFirst || top.popDisposition == RoutePopDisposition.doNotPop) {
      return false;
    }
    navigator.pop();
  }
}
