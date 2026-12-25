import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

String bookingLocationWithReturnTo({
  required String bookingLocation,
  required String returnTo,
}) {
  final target = Uri.parse(bookingLocation);
  return target
      .replace(
        queryParameters: {...target.queryParameters, 'returnTo': returnTo},
      )
      .toString();
}

/// Chồng màn đang mở ngay trước khi sang đặt lịch. Đặt lịch là một tab nên phải `go`, mà `go` bỏ hết màn phía sau;
/// giữ lại để quay lại đúng chỗ, vuốt lùi tiếp vẫn còn màn để về.
final _origins = Expando<({String location, RouteMatchList matches})>();

/// Rời màn đặt lịch về nơi đã mở nó.
void returnFromBooking(BuildContext context, String returnTo) {
  final router = GoRouter.of(context);
  final origin = _origins[router];
  _origins[router] = null;
  if (origin != null && origin.location == returnTo) {
    router.restore(origin.matches);
  } else {
    router.go(returnTo);
  }
}

void openBookingFromCurrentRoute(BuildContext context, String bookingLocation) {
  final returnTo = GoRouterState.of(context).uri.toString();
  final router = GoRouter.of(context);
  _origins[router] = (
    location: returnTo,
    matches: router.routerDelegate.currentConfiguration,
  );
  context.go(
    bookingLocationWithReturnTo(
      bookingLocation: bookingLocation,
      returnTo: returnTo,
    ),
  );
}
