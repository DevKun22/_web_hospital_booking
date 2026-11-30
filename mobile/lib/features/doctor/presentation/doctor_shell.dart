import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/lifecycle/foreground_poller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';

/// Khung của khu vực bác sĩ: thanh điều hướng dưới với các tab Hôm nay, Lịch hẹn, Lịch làm việc, Thông báo, Tài khoản.
/// Thêm tab là thêm một nhánh ở router và một mục ở [_destinations]. Huy hiệu số thông báo chưa đọc làm mới định kỳ
/// khi ứng dụng ở tiền cảnh (xuống nền thì dừng, không gọi API vô ích).
class DoctorShell extends ConsumerStatefulWidget {
  const DoctorShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  /// Chỉ số tab Thông báo trong [_destinations], nơi gắn huy hiệu.
  static const _notificationsIndex = 3;

  static const _destinations = <({IconData icon, String label})>[
    (icon: Icons.today_outlined, label: 'Hôm nay'),
    (icon: Icons.event_note_outlined, label: 'Lịch hẹn'),
    (icon: Icons.calendar_month_outlined, label: 'Lịch làm việc'),
    (icon: Icons.notifications_none_outlined, label: 'Thông báo'),
    (icon: Icons.person_outline_outlined, label: 'Tài khoản'),
  ];

  @override
  ConsumerState<DoctorShell> createState() => _DoctorShellState();
}

class _DoctorShellState extends ConsumerState<DoctorShell> {
  late final ForegroundPoller _poller = ForegroundPoller(
    interval: const Duration(seconds: 60),
    onTick: () => ref.invalidate(doctorUnreadCountProvider),
  );

  @override
  void initState() {
    super.initState();
    _poller.start();
  }

  @override
  void dispose() {
    _poller.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final unread = ref.watch(doctorUnreadCountProvider).value ?? 0;
    final shell = widget.navigationShell;
    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (index) =>
            shell.goBranch(index, initialLocation: index == shell.currentIndex),
        destinations: [
          for (final (index, item) in DoctorShell._destinations.indexed)
            NavigationDestination(
              icon: index == DoctorShell._notificationsIndex
                  ? Badge(
                      isLabelVisible: unread > 0,
                      label: Text(unread > 99 ? '99+' : '$unread'),
                      child: Icon(item.icon),
                    )
                  : Icon(item.icon),
              label: item.label,
            ),
        ],
      ),
    );
  }
}
