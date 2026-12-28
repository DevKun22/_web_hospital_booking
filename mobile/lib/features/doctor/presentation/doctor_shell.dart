import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/lifecycle/foreground_poller.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update_sheet.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_data_refresh.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';

/// Khung của khu vực bác sĩ: thanh điều hướng dưới với các tab Lịch khám, Hồ sơ, Lịch làm việc, Tài khoản; Thông báo là chuông
/// ở thanh trên (`DoctorBellAction`). Thêm tab là thêm một nhánh ở router và một mục ở [_destinations]. Số thông báo chưa
/// đọc làm mới định kỳ khi ứng dụng ở tiền cảnh (xuống nền thì dừng, không gọi API vô ích); mở lại ứng dụng thì làm mới
/// toàn bộ dữ liệu khám.
class DoctorShell extends ConsumerStatefulWidget {
  const DoctorShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  static const _destinations = <({IconData icon, String label})>[
    (icon: Icons.event_note_outlined, label: 'Lịch khám'),
    (icon: Icons.folder_open_outlined, label: 'Hồ sơ'),
    (icon: Icons.calendar_month_outlined, label: 'Lịch làm việc'),
    (icon: Icons.person_outline_outlined, label: 'Tài khoản'),
  ];

  @override
  ConsumerState<DoctorShell> createState() => DoctorShellState();
}

class DoctorShellState extends ConsumerState<DoctorShell> {
  late final ForegroundPoller _poller = ForegroundPoller(
    interval: const Duration(seconds: 60),
    onTick: () => ref.invalidate(doctorUnreadCountProvider),
  );

  late final AppLifecycleListener _lifecycle;

  /// Lúc ứng dụng bị ẩn; test đặt lại để giả lập rời lâu.
  @visibleForTesting
  DateTime? hiddenAt;

  void _onShown() {
    final leftAt = hiddenAt;
    hiddenAt = null;
    if (leftAt == null ||
        DateTime.now().difference(leftAt) <
            DoctorDataRefresh.awayBeforeRefresh) {
      return;
    }
    unawaited(ref.read(doctorDataRefreshProvider).all());
  }

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onHide: () => hiddenAt = DateTime.now(),
      onShow: _onShown,
    );
    _poller.start();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _poller.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final shell = widget.navigationShell;
    return AppUpdatePrompt(
      onFirstTab: shell.currentIndex == 0,
      child: Scaffold(
        body: shell,
        bottomNavigationBar: NavigationBar(
          selectedIndex: shell.currentIndex,
          onDestinationSelected: (index) => shell.goBranch(
            index,
            initialLocation: index == shell.currentIndex,
          ),
          destinations: [
            for (final item in DoctorShell._destinations)
              NavigationDestination(icon: Icon(item.icon), label: item.label),
          ],
        ),
      ),
    );
  }
}
