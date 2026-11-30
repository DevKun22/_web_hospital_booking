import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/app/navigation/main_navigation_destination.dart';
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
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.sm,
      0,
      AppSpacing.sm,
      AppSpacing.xs,
    ),
    child: SafeArea(
      top: false,
      child: SizedBox(
        height: 64,
        child: Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.center,
          children: [
            Positioned.fill(
              child: Material(
                color: context.colors.surface,
                elevation: 0,
                surfaceTintColor: Colors.transparent,
                shape: StadiumBorder(
                  side: BorderSide(color: context.colors.border),
                ),
                shadowColor: context.colors.shadowTint,
                // Chừa lề hai đầu để nhãn "Trang chủ", "Tài khoản" nằm trọn trong khung bo tròn.
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                  ),
                  child: Row(
                    children: List.generate(_destinations.length, (index) {
                      if (index == MainNavigationBranch.booking.index) {
                        return const Expanded(child: SizedBox());
                      }
                      return Expanded(
                        child: MainNavigationItem(
                          key: ValueKey('main-navigation-item-$index'),
                          destination: _destinations[index],
                          selected: currentIndex == index,
                          badgeCount: 0,
                          onTap: () => onDestinationSelected(index),
                        ),
                      );
                    }),
                  ),
                ),
              ),
            ),
            Positioned(
              top: -22,
              child: MainPrimaryNavigationItem(
                key: ValueKey(
                  'main-navigation-item-${MainNavigationBranch.booking.index}',
                ),
                destination: _destinations[MainNavigationBranch.booking.index],
                selected: currentIndex == MainNavigationBranch.booking.index,
                onTap: () =>
                    onDestinationSelected(MainNavigationBranch.booking.index),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class MainNavigationItem extends StatelessWidget {
  const MainNavigationItem({
    super.key,
    required this.destination,
    required this.selected,
    required this.badgeCount,
    required this.onTap,
  });

  final MainNavigationDestination destination;
  final bool selected;
  final int badgeCount;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final foreground = selected ? context.colors.primary : context.colors.muted;
    final animationDuration = AppMotion.responsive(context, AppMotion.fast);

    return Semantics(
      button: true,
      selected: selected,
      label: destination.label,
      excludeSemantics: true,
      child: Tooltip(
        message: destination.label,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.hair,
              AppSpacing.sm,
              AppSpacing.hair,
              AppSpacing.xxs,
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Badge.count(
                  count: badgeCount > 99 ? 99 : badgeCount,
                  isLabelVisible: badgeCount > 0,
                  backgroundColor: colorScheme.error,
                  child: AnimatedContainer(
                    duration: animationDuration,
                    curve: AppMotion.emphasized,
                    width: 38,
                    height: 30,
                    decoration: BoxDecoration(
                      color: selected
                          ? context.colors.primarySoft
                          : Colors.transparent,
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: AnimatedScale(
                      duration: animationDuration,
                      scale: selected ? 1 : 0.92,
                      child: Icon(
                        selected ? destination.selectedIcon : destination.icon,
                        size: 22,
                        color: foreground,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                // Thu nhỏ vừa đủ thay vì cắt mép: nhãn "Trang chủ", "Tài khoản" sát mép thanh ở cỡ chữ chú thích 12.
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    destination.label,
                    maxLines: 1,
                    softWrap: false,
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: selected
                          ? context.colors.primary
                          : context.colors.muted,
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

class MainPrimaryNavigationItem extends StatelessWidget {
  const MainPrimaryNavigationItem({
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
    final animationDuration = AppMotion.responsive(context, AppMotion.fast);
    return Semantics(
      button: true,
      selected: selected,
      label: destination.label,
      excludeSemantics: true,
      child: Tooltip(
        message: destination.label,
        child: InkResponse(
          onTap: onTap,
          radius: 42,
          child: SizedBox(
            width: 86,
            height: 78,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                AnimatedScale(
                  duration: animationDuration,
                  scale: selected ? 1.05 : 1,
                  child: Container(
                    width: 56,
                    height: 56,
                    decoration: BoxDecoration(
                      color: context.colors.primary,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: context.colors.surface,
                        width: 4,
                      ),
                      boxShadow: AppShadow.floating,
                    ),
                    child: Icon(
                      destination.selectedIcon,
                      color: context.colors.onPrimary,
                      size: 28,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.hair),
                Text(
                  destination.label,
                  maxLines: 1,
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: context.colors.primary,
                    height: 1,
                    fontWeight: AppFontWeight.strong,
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
