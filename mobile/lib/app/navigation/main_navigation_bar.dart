import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_icon.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class MainBottomNavigationBar extends StatelessWidget {
  const MainBottomNavigationBar({
    super.key,
    required this.currentIndex,
    required this.onDestinationSelected,
  });

  final int currentIndex;
  final ValueChanged<int> onDestinationSelected;

  static const _destinations = <MainNavigationDestination>[
    MainNavigationDestination(
      label: 'Trang chủ',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home_outlined,
    ),
    MainNavigationDestination(
      label: 'Dịch vụ',
      icon: Icons.grid_view_outlined,
      selectedIcon: Icons.grid_view_outlined,
    ),
    MainNavigationDestination(
      label: 'Đặt lịch',
      icon: Icons.event_available_outlined,
      selectedIcon: Icons.event_available_outlined,
      isPrimaryAction: true,
    ),
    MainNavigationDestination(
      label: 'Lịch hẹn',
      icon: Icons.calendar_month_outlined,
      selectedIcon: Icons.calendar_month_outlined,
    ),
    MainNavigationDestination(
      label: 'Tài khoản',
      icon: Icons.person_outline_outlined,
      selectedIcon: Icons.person_outlined,
    ),
  ];

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.colors.surface,
      border: Border(top: BorderSide(color: context.colors.border)),
    ),
    child: SafeArea(
      top: false,
      child: SizedBox(
        height: 64,
        child: Stack(
          children: [
            Row(
              children: List.generate(
                _destinations.length,
                (index) => Expanded(
                  child: MainNavigationItem(
                    key: ValueKey('main-navigation-item-$index'),
                    destination: _destinations[index],
                    selected: currentIndex == index,
                    onTap: () => onDestinationSelected(index),
                  ),
                ),
              ),
            ),
            // Vạch ngang sát mép trên, trượt sang mục đang chọn.
            IgnorePointer(
              child: AnimatedAlign(
                duration: AppMotion.responsive(context, AppMotion.standard),
                curve: AppMotion.emphasized,
                alignment: Alignment(
                  -1 + 2 * currentIndex / (_destinations.length - 1),
                  -1,
                ),
                child: FractionallySizedBox(
                  widthFactor: 1 / _destinations.length,
                  child: Align(
                    heightFactor: 1,
                    child: Container(
                      key: const Key('main-navigation-indicator'),
                      width: 36,
                      height: 3,
                      decoration: BoxDecoration(
                        color: context.colors.primary,
                        borderRadius: const BorderRadius.vertical(
                          bottom: Radius.circular(3),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Một mục của thanh dưới. Chọn hay nhấn chỉ đổi icon, chữ và vạch ở mép trên thanh, không có nền phủ phía sau; riêng "Đặt lịch" là nút tròn
/// đặc nằm gọn trong thanh.
class MainNavigationItem extends StatelessWidget {
  const MainNavigationItem({
    super.key,
    required this.destination,
    required this.selected,
    required this.onTap,
  });

  final MainNavigationDestination destination;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final primaryAction = destination.isPrimaryAction;
    final foreground = selected || primaryAction
        ? colors.primary
        : colors.muted;
    final icon = AppIcon(
      selected ? destination.selectedIcon : destination.icon,
      size: primaryAction ? 22 : 24,
      color: primaryAction ? colors.onPrimary : foreground,
    );

    return Semantics(
      button: true,
      selected: selected,
      label: destination.label,
      excludeSemantics: true,
      onTap: onTap,
      child: PressScale(
        child: InkWell(
          onTap: onTap,
          overlayColor: const WidgetStatePropertyAll(Colors.transparent),
          splashFactory: NoSplash.splashFactory,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.hair),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                SizedBox(
                  height: 34,
                  child: Center(
                    child: primaryAction
                        ? DecoratedBox(
                            decoration: BoxDecoration(
                              color: colors.primary,
                              shape: BoxShape.circle,
                            ),
                            child: SizedBox.square(dimension: 34, child: icon),
                          )
                        : icon,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                // Thu nhỏ vừa đủ thay vì cắt mép nhãn dài ở cỡ chữ lớn.
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    destination.label,
                    maxLines: 1,
                    softWrap: false,
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: foreground,
                      height: 1.15,
                      fontWeight: selected
                          ? AppFontWeight.strong
                          : AppFontWeight.medium,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class MainNavigationDestination {
  const MainNavigationDestination({
    required this.label,
    required this.icon,
    required this.selectedIcon,
    this.isPrimaryAction = false,
  });

  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final bool isPrimaryAction;
}
