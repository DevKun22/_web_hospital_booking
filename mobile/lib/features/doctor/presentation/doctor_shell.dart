import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

/// Khung của khu vực bác sĩ: thanh điều hướng dưới với các tab đã có. Thêm tab (Lịch hẹn, Lịch làm việc, Thông báo)
/// là thêm một nhánh ở router và một mục ở [_destinations], không đổi nơi khác.
class DoctorShell extends StatelessWidget {
  const DoctorShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  static const _destinations = <({IconData icon, String label})>[
    (icon: Icons.today_outlined, label: 'Hôm nay'),
    (icon: Icons.event_note_outlined, label: 'Lịch hẹn'),
    (icon: Icons.person_outline_outlined, label: 'Tài khoản'),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
    body: navigationShell,
    bottomNavigationBar: NavigationBar(
      selectedIndex: navigationShell.currentIndex,
      onDestinationSelected: (index) => navigationShell.goBranch(
        index,
        initialLocation: index == navigationShell.currentIndex,
      ),
      destinations: [
        for (final item in _destinations)
          NavigationDestination(icon: Icon(item.icon), label: item.label),
      ],
    ),
  );
}
