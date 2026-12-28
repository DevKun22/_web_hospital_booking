import 'package:hospital_booking_mobile/app/navigation/main_navigation_bar.dart';
import 'package:hospital_booking_mobile/app/navigation/main_navigation_destination.dart';
import 'package:hospital_booking_mobile/app/navigation/swipe_between_tabs.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/sync/patient_data_sync_coordinator.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update_sheet.dart';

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

    void select(int index) {
      widget.historyController.selectBranch(index);
      unawaited(
        ref
            .read(patientDataSyncCoordinatorProvider)
            .handleMainBranchSelected(index),
      );
    }

    return AppUpdatePrompt(
      onFirstTab: widget.navigationShell.currentIndex == 0,
      child: Scaffold(
        body: SwipeBetweenTabs(
          index: widget.navigationShell.currentIndex,
          count: MainNavigationBranch.values.length,
          onSelected: select,
          child: widget.navigationShell,
        ),
        bottomNavigationBar: MainBottomNavigationBar(
          currentIndex: widget.navigationShell.currentIndex,
          onDestinationSelected: select,
        ),
      ),
    );
  }
}
