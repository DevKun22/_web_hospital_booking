import 'package:hospital_booking_mobile/app/navigation/app_link.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/app/navigation/app_back_button_dispatcher.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter/services.dart';
import 'package:hospital_booking_mobile/core/widgets/app_connection_banner.dart';
import 'package:hospital_booking_mobile/app/app_orientation_policy.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/router/app_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/app/sync/patient_data_sync_coordinator.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_history_provider.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';
import 'package:hospital_booking_mobile/features/security/presentation/app_lock_gate.dart';

import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_push_controller.dart';

final rootScaffoldMessengerKey = GlobalKey<ScaffoldMessengerState>();

/// Đặt màu thanh trạng thái và thanh điều hướng hệ thống theo chế độ sáng/tối.
class AppSystemUiStyle extends StatelessWidget {
  const AppSystemUiStyle({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final icons = isDark ? Brightness.light : Brightness.dark;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: icons,
        statusBarBrightness: isDark ? Brightness.dark : Brightness.light,
        systemNavigationBarColor: context.colors.canvas,
        systemNavigationBarIconBrightness: icons,
        systemNavigationBarDividerColor: Colors.transparent,
      ),
      child: child,
    );
  }
}

class HospitalBookingApp extends ConsumerStatefulWidget {
  const HospitalBookingApp({super.key});

  @override
  ConsumerState<HospitalBookingApp> createState() => _HospitalBookingAppState();
}

class _HospitalBookingAppState extends ConsumerState<HospitalBookingApp>
    with WidgetsBindingObserver {
  GoRouter? _router;
  late AppBackButtonDispatcher _backButtonDispatcher;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      ref.read(appLockControllerProvider.notifier).noteBackgrounded();
    }
    if (state == AppLifecycleState.resumed) {
      ref.read(appLockControllerProvider.notifier).handleAppResumed();
      unawaited(
        ref.read(patientDataSyncCoordinatorProvider).handleAppResumed(),
      );
    }
  }

  /// Liên kết từ trang kết quả thanh toán khi app đang chạy: mở theo quy tắc chung để giữ các màn đã đi qua.
  /// Bộ này đăng ký trước bộ định tuyến nên nhận liên kết trước; trả về false thì bộ định tuyến xử lý như cũ.
  @override
  Future<bool> didPushRouteInformation(
    RouteInformation routeInformation,
  ) async {
    final router = _router;
    final location = appLinkLocation(routeInformation.uri);
    if (router == null || location == null) return false;
    openScreen(router, location);
    return true;
  }

  void _bindRouter(GoRouter router) {
    if (identical(_router, router)) return;
    _router?.routeInformationProvider.removeListener(_dismissSnackBar);
    _router = router;
    _backButtonDispatcher = AppBackButtonDispatcher(router);
    router.routeInformationProvider.addListener(_dismissSnackBar);
  }

  void _dismissSnackBar() {
    rootScaffoldMessengerKey.currentState?.hideCurrentSnackBar();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _router?.routeInformationProvider.removeListener(_dismissSnackBar);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    _bindRouter(router);
    ref.watch(searchHistoryAccountGuardProvider);
    // Push của bác sĩ: chạm vào push thì mở đúng màn trong khu vực bác sĩ.
    ref.listen(doctorPushControllerProvider, (previous, next) {
      if (next.messageEvent == (previous?.messageEvent ?? 0)) return;
      final destination = next.navigationDestination;
      if (destination == null) return;
      ref.read(doctorPushControllerProvider.notifier).acknowledgeNavigation();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        openScreen(router, destination);
      });
    });
    ref.listen(pushNotificationsControllerProvider, (previous, next) {
      final controller = ref.read(pushNotificationsControllerProvider.notifier);
      final previousEvent = previous?.messageEvent ?? 0;
      if (next.messageEvent == previousEvent) return;

      // Xóa đích ngay, không đợi vẽ xong khung hình: thông báo khác đến sát đó sẽ không mở lại đích cũ.
      final destination = next.navigationDestination;
      if (destination != null) controller.acknowledgeNavigation();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (destination != null) {
          openScreen(router, destination);
          return;
        }

        final message = next.foregroundMessage;
        if (message == null) return;
        rootScaffoldMessengerKey.currentState
          ?..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text('${message.displayTitle}\n${message.displayBody}'),
              action: SnackBarAction(
                label: 'Xem',
                onPressed: controller.openForegroundMessage,
              ),
            ),
          );
      });
    });

    return MaterialApp.router(
      title: AppBrand.name,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      themeMode: ThemeMode.system,
      locale: const Locale('vi'),
      supportedLocales: const [Locale('vi')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      scaffoldMessengerKey: rootScaffoldMessengerKey,
      routeInformationProvider: router.routeInformationProvider,
      routeInformationParser: router.routeInformationParser,
      routerDelegate: router.routerDelegate,
      backButtonDispatcher: _backButtonDispatcher,
      builder: (context, child) => AppOrientationPolicy(
        child: AppSystemUiStyle(
          child: AppConnectionOverlay(
            child: AppLockGate(child: child ?? const SizedBox.shrink()),
          ),
        ),
      ),
    );
  }
}
