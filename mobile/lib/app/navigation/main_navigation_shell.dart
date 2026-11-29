import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/main_navigation_destination.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/app/sync/patient_data_sync_coordinator.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class MainNavigationHistoryController extends ChangeNotifier {
  static const _homeIndex = 0;
  static const _maximumHistoryLength = 20;

  final List<int> _branchHistory = <int>[];
  StatefulNavigationShell? _navigationShell;
  int? _currentIndex;
  int? _pendingIndex;
  int? _pendingPreviousIndex;
  bool _notificationScheduled = false;
  bool _disposed = false;

  bool get canExitApp =>
      (_currentIndex ?? _homeIndex) == _homeIndex && _branchHistory.isEmpty;

  void attach(StatefulNavigationShell navigationShell) {
    _navigationShell = navigationShell;
    final actualIndex = navigationShell.currentIndex;
    if (_currentIndex == null) {
      _currentIndex = actualIndex;
      return;
    }
    if (actualIndex == _currentIndex) {
      if (_pendingIndex == actualIndex) _clearPendingNavigation();
      return;
    }

    if (_pendingIndex != null) {
      if (actualIndex != _pendingIndex &&
          _branchHistory.lastOrNull == _pendingPreviousIndex) {
        _branchHistory.removeLast();
      }
      _clearPendingNavigation();
    } else {
      _remember(_currentIndex!);
    }
    _currentIndex = actualIndex;
    _scheduleNotification();
  }

  void selectBranch(int index) {
    final navigationShell = _navigationShell;
    if (navigationShell == null) return;
    final currentIndex = _currentIndex ?? navigationShell.currentIndex;
    if (index == currentIndex) {
      navigationShell.goBranch(index, initialLocation: true);
      return;
    }

    _remember(currentIndex);
    _pendingIndex = index;
    _pendingPreviousIndex = currentIndex;
    _currentIndex = index;
    notifyListeners();
    navigationShell.goBranch(index);
  }

  void restorePreviousBranch() {
    final navigationShell = _navigationShell;
    if (navigationShell == null || canExitApp) return;
    final currentIndex = _currentIndex ?? navigationShell.currentIndex;
    final previousIndex = _branchHistory.isNotEmpty
        ? _branchHistory.removeLast()
        : _homeIndex;
    if (previousIndex == currentIndex) return;

    _pendingIndex = previousIndex;
    _pendingPreviousIndex = currentIndex;
    _currentIndex = previousIndex;
    notifyListeners();
    navigationShell.goBranch(previousIndex);
  }

  void _remember(int index) {
    if (_branchHistory.lastOrNull == index) return;
    _branchHistory.add(index);
    if (_branchHistory.length > _maximumHistoryLength) {
      _branchHistory.removeAt(0);
    }
  }

  void _clearPendingNavigation() {
    _pendingIndex = null;
    _pendingPreviousIndex = null;
  }

  void _scheduleNotification() {
    if (_notificationScheduled) return;
    _notificationScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _notificationScheduled = false;
      if (!_disposed) notifyListeners();
    });
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

class MainBranchBackScope extends StatelessWidget {
  const MainBranchBackScope({
    required this.controller,
    required this.child,
    super.key,
  });

  final MainNavigationHistoryController controller;
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    child: child,
    builder: (context, child) => PopScope<void>(
      canPop: controller.canExitApp,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) controller.restorePreviousBranch();
      },
      child: child!,
    ),
  );
}

class MainNavigationShell extends ConsumerStatefulWidget {
  const MainNavigationShell({
    required this.navigationShell,
    required this.historyController,
    super.key,
  });

  final StatefulNavigationShell navigationShell;
  final MainNavigationHistoryController historyController;

  @override
  ConsumerState<MainNavigationShell> createState() =>
      _MainNavigationShellState();
}

class _MainNavigationShellState extends ConsumerState<MainNavigationShell> {
  @override
  Widget build(BuildContext context) {
    widget.historyController.attach(widget.navigationShell);

    return Scaffold(
      body: widget.navigationShell,
      bottomNavigationBar: _MainBottomNavigationBar(
        currentIndex: widget.navigationShell.currentIndex,
        onDestinationSelected: (index) {
          widget.historyController.selectBranch(index);
          unawaited(
            ref
                .read(patientDataSyncCoordinatorProvider)
                .handleMainBranchSelected(index),
          );
        },
      ),
    );
  }
}

class _MainBottomNavigationBar extends StatelessWidget {
  const _MainBottomNavigationBar({
    required this.currentIndex,
    required this.onDestinationSelected,
  });

  final int currentIndex;
  final ValueChanged<int> onDestinationSelected;

  static const _destinations = <_NavigationDestination>[
    _NavigationDestination(
      label: 'Trang chủ',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home_outlined,
    ),
    _NavigationDestination(
      label: 'Dịch vụ',
      icon: Icons.grid_view_outlined,
      selectedIcon: Icons.grid_view_outlined,
    ),
    _NavigationDestination(
      label: 'Đặt lịch',
      icon: Icons.event_available_outlined,
      selectedIcon: Icons.event_available_outlined,
      isPrimaryAction: true,
    ),
    _NavigationDestination(
      label: 'Lịch hẹn',
      icon: Icons.calendar_month_outlined,
      selectedIcon: Icons.calendar_month_outlined,
    ),
    _NavigationDestination(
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
                        child: _NavigationItem(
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
              child: _PrimaryNavigationItem(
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

class _NavigationItem extends StatelessWidget {
  const _NavigationItem({
    super.key,
    required this.destination,
    required this.selected,
    required this.badgeCount,
    required this.onTap,
  });

  final _NavigationDestination destination;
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

class _PrimaryNavigationItem extends StatelessWidget {
  const _PrimaryNavigationItem({
    super.key,
    required this.destination,
    required this.selected,
    required this.onTap,
  });

  final _NavigationDestination destination;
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

class _NavigationDestination {
  const _NavigationDestination({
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
