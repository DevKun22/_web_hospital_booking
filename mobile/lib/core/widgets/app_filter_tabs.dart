import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Thanh tab lọc dùng chung (Hóa đơn, Lịch hẹn, Thông báo): các nhãn ngắn trên nền xanh nhạt, mục đang chọn nổi trắng.
class AppFilterTabs<T> extends StatelessWidget {
  const AppFilterTabs({
    super.key,
    required this.items,
    required this.selected,
    required this.labelOf,
    required this.onChanged,
  });

  final List<T> items;
  final T selected;
  final String Function(T) labelOf;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.xxs),
      decoration: BoxDecoration(
        color: colors.primarySoft,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        children: [
          for (final item in items)
            Expanded(
              child: Semantics(
                button: true,
                selected: item == selected,
                label: labelOf(item),
                child: ExcludeSemantics(
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => onChanged(item),
                    child: AnimatedContainer(
                      duration: AppMotion.responsive(context, AppMotion.fast),
                      padding: const EdgeInsets.symmetric(
                        vertical: AppSpacing.xs,
                      ),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: item == selected
                            ? colors.primary
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                      child: Text(
                        labelOf(item),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.labelMedium
                            ?.copyWith(
                              color: item == selected
                                  ? colors.onPrimary
                                  : colors.muted,
                              fontWeight: item == selected
                                  ? AppFontWeight.strong
                                  : AppFontWeight.medium,
                            ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Vuốt ngang trên nội dung để sang tab kế (trái: tab sau, phải: tab trước), cùng thứ tự với [AppFilterTabs].
/// Kéo là nội dung nhích theo ngón tay có lực cản; kéo đủ xa (hoặc hất nhanh) thì đổi tab, nội dung trượt và hiện dần từ phía vuốt.
/// Không đổi khóa hay dựng lại nội dung nên vị trí cuộn và trạng thái bên trong được giữ nguyên.
class AppSwipeTabs<T> extends StatefulWidget {
  const AppSwipeTabs({
    super.key,
    required this.items,
    required this.selected,
    required this.onChanged,
    required this.child,
    this.animateChild = true,
  });

  final List<T> items;
  final T selected;
  final ValueChanged<T> onChanged;
  final Widget child;

  /// True: cả [child] nhích và hiện dần (dùng khi [child] chỉ là phần nội dung của tab).
  /// False: [child] đứng yên; chỉ các phần bọc bằng [AppSwipeFade] hoặc [AppSwipeSliverFade] mờ rồi hiện dần
  /// (dùng khi [child] là cả màn có đầu trang và bộ chọn).
  final bool animateChild;

  @override
  State<AppSwipeTabs<T>> createState() => _AppSwipeTabsState<T>();
}

class _AppSwipeTabsState<T> extends State<AppSwipeTabs<T>>
    with SingleTickerProviderStateMixin {
  /// Kéo quá ngưỡng này (px) là đổi tab, dù không hất nhanh.
  static const _distanceThreshold = 56.0;
  static const _velocityThreshold = 250.0;
  static const _maxFollow = 36.0;

  late final AnimationController _settle = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 260),
  )..value = 1;
  double _drag = 0;
  double _enterFrom = 0;

  @override
  void dispose() {
    _settle.dispose();
    super.dispose();
  }

  void _onUpdate(DragUpdateDetails details) {
    final next = (_drag + details.delta.dx).clamp(-160.0, 160.0);
    setState(() => _drag = next);
  }

  void _onEnd(DragEndDetails details) {
    final velocity = details.primaryVelocity ?? 0;
    final dragged = _drag;
    final direction = (dragged.abs() >= _distanceThreshold)
        ? (dragged < 0 ? 1 : -1)
        : (velocity.abs() >= _velocityThreshold ? (velocity < 0 ? 1 : -1) : 0);
    final next = widget.items.indexOf(widget.selected) + direction;
    if (direction == 0 || next < 0 || next >= widget.items.length) {
      _release(0);
      return;
    }
    _release(direction.toDouble());
    widget.onChanged(widget.items[next]);
  }

  /// Nhả tay: nội dung về chỗ cũ; nếu đã đổi tab thì trượt vào từ phía vuốt.
  void _release(double direction) {
    final reduce = MediaQuery.disableAnimationsOf(context);
    setState(() {
      _enterFrom = direction == 0 ? _drag * 0.25 : direction * _maxFollow;
      _drag = 0;
    });
    if (reduce) {
      _settle.value = 1;
      return;
    }
    _settle
      ..value = 0
      ..animateTo(1, curve: Curves.easeOutCubic);
  }

  @override
  Widget build(BuildContext context) => _SwipeScope(
    settle: _settle,
    child: GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragUpdate: _onUpdate,
      onHorizontalDragEnd: _onEnd,
      onHorizontalDragCancel: () => _release(0),
      child: widget.animateChild
          ? AnimatedBuilder(
              animation: _settle,
              builder: (context, child) {
                final t = _settle.value;
                final follow = _drag * 0.25;
                final offset = follow + _enterFrom * (1 - t);
                return Opacity(
                  opacity: (0.55 + 0.45 * t).clamp(0.0, 1.0),
                  child: Transform.translate(
                    offset: Offset(offset, 0),
                    child: child,
                  ),
                );
              },
              child: widget.child,
            )
          : widget.child,
    ),
  );
}

class _SwipeScope extends InheritedWidget {
  const _SwipeScope({required this.settle, required super.child});

  final Animation<double> settle;

  @override
  bool updateShouldNotify(_SwipeScope oldWidget) => settle != oldWidget.settle;
}

double _fadeOf(double t) => (0.45 + 0.55 * t).clamp(0.0, 1.0);

/// Phần nội dung của tab mờ rồi hiện dần khi đổi tab bằng [AppSwipeTabs] (animateChild: false). Ngoài [AppSwipeTabs] thì không đổi gì.
class AppSwipeFade extends StatelessWidget {
  const AppSwipeFade({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<_SwipeScope>();
    if (scope == null) return child;
    return AnimatedBuilder(
      animation: scope.settle,
      builder: (context, child) =>
          Opacity(opacity: _fadeOf(scope.settle.value), child: child),
      child: child,
    );
  }
}

/// Bản dùng trong CustomScrollView cho danh sách của tab.
class AppSwipeSliverFade extends StatelessWidget {
  const AppSwipeSliverFade({super.key, required this.sliver});

  final Widget sliver;

  @override
  Widget build(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<_SwipeScope>();
    if (scope == null) return sliver;
    return AnimatedBuilder(
      animation: scope.settle,
      builder: (context, child) =>
          SliverOpacity(opacity: _fadeOf(scope.settle.value), sliver: child),
      child: sliver,
    );
  }
}

/// Chip lọc chọn một: dùng cho bộ lọc theo khoa, theo loại trong các danh sách.
class AppFilterChip extends StatelessWidget {
  const AppFilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return ChoiceChip(
      label: Text(label),
      labelStyle: TextStyle(
        color: selected ? colors.onPrimary : colors.ink,
        fontWeight: selected ? AppFontWeight.strong : AppFontWeight.medium,
      ),
      selected: selected,
      selectedColor: colors.primary,
      showCheckmark: false,
      onSelected: (_) => onTap(),
    );
  }
}
