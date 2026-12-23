import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';

/// Vuốt ngang để sang tab kề bên ở thanh điều hướng. Vùng tự cuộn ngang (ảnh quảng bá, dải bác sĩ, gói khám)
/// nhận cử chỉ trước nên vẫn lướt như cũ; riêng trang tab trong màn thì vuốt quá mép mới chuyển tab lớn.
class SwipeBetweenTabs extends StatefulWidget {
  const SwipeBetweenTabs({
    required this.index,
    required this.count,
    required this.onSelected,
    required this.child,
    super.key,
  });

  final int index;
  final int count;
  final ValueChanged<int> onSelected;
  final Widget child;

  /// Quãng kéo hoặc tốc độ buông tay tối thiểu để tính là vuốt đổi tab.
  static const minDistance = 90.0;
  static const minVelocity = 500.0;

  @override
  State<SwipeBetweenTabs> createState() => _SwipeBetweenTabsState();
}

class _SwipeBetweenTabsState extends State<SwipeBetweenTabs>
    with SingleTickerProviderStateMixin {
  late final AnimationController _slide = AnimationController(
    vsync: this,
    duration: AppMotion.standard,
    value: 1,
  );
  double _from = 0;
  double _dragged = 0;

  @override
  void dispose() {
    _slide.dispose();
    super.dispose();
  }

  /// [step] = 1 sang tab bên phải, -1 về tab bên trái.
  void _move(int step) {
    final next = widget.index + step;
    if (next < 0 || next >= widget.count) return;
    if (!MediaQuery.disableAnimationsOf(context)) {
      _from = 0.18 * step;
      unawaited(_slide.forward(from: 0));
    }
    widget.onSelected(next);
  }

  @override
  Widget build(BuildContext context) => NotificationListener<TabPagerEdgeSwipe>(
    onNotification: (swipe) {
      _move(swipe.step);
      return true;
    },
    child: GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragStart: (_) => _dragged = 0,
      onHorizontalDragUpdate: (details) =>
          _dragged += details.primaryDelta ?? 0,
      onHorizontalDragEnd: (details) {
        final velocity = details.primaryVelocity ?? 0;
        if (_dragged.abs() >= SwipeBetweenTabs.minDistance ||
            velocity.abs() >= SwipeBetweenTabs.minVelocity) {
          _move(_dragged < 0 ? 1 : -1);
        }
      },
      child: ClipRect(
        child: AnimatedBuilder(
          animation: _slide,
          child: widget.child,
          builder: (context, child) => FractionalTranslation(
            translation: Offset(
              _from * (1 - AppMotion.emphasized.transform(_slide.value)),
              0,
            ),
            child: child,
          ),
        ),
      ),
    ),
  );
}
