import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Thanh tab lọc dùng chung (Dịch vụ, Hóa đơn, Lịch hẹn, Thông báo): các nhãn ngắn trên nền xanh nhạt, viên chọn tô màu chính.
/// Viên chọn trượt mượt sang tab mới; khi đi cùng [AppTabPager] (truyền [scroll] và [position]) nó trượt theo ngón tay lúc vuốt trang.
class AppFilterTabs<T> extends StatelessWidget {
  const AppFilterTabs({
    super.key,
    required this.items,
    required this.selected,
    required this.labelOf,
    required this.onChanged,
    this.scroll,
    this.position,
  });

  final List<T> items;
  final T selected;
  final String Function(T) labelOf;
  final ValueChanged<T> onChanged;

  /// Phát tín hiệu mỗi khi trang đang cuộn (thường là PageController).
  final Listenable? scroll;

  /// Vị trí trang hiện tại dạng số thực (0 đến n - 1), ví dụ 0,4 là đang kéo 40% sang tab thứ hai.
  final double Function()? position;

  @override
  Widget build(BuildContext context) {
    final index = items.indexOf(selected).clamp(0, items.length - 1);
    if (scroll != null && position != null) {
      return AnimatedBuilder(
        animation: scroll!,
        builder: (context, _) => _build(context, position!()),
      );
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(end: index.toDouble()),
      duration: AppMotion.responsive(context, AppMotion.standard),
      curve: AppMotion.emphasized,
      builder: (context, pos, _) => _build(context, pos),
    );
  }

  Widget _build(BuildContext context, double pos) {
    final colors = context.colors;
    final n = items.length;
    final nearest = pos.round().clamp(0, n - 1);
    final x = n <= 1 ? 0.0 : -1 + 2 * pos.clamp(0, n - 1) / (n - 1);
    return Container(
      padding: const EdgeInsets.all(AppSpacing.xxs),
      decoration: BoxDecoration(
        color: colors.primarySoft,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Stack(
        children: [
          Positioned.fill(
            child: Align(
              alignment: Alignment(x, 0),
              child: FractionallySizedBox(
                widthFactor: 1 / n,
                heightFactor: 1,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: colors.primary,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                  ),
                ),
              ),
            ),
          ),
          Row(
            children: [
              for (var i = 0; i < n; i++)
                Expanded(
                  child: Semantics(
                    button: true,
                    selected: items[i] == selected,
                    label: labelOf(items[i]),
                    child: ExcludeSemantics(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => onChanged(items[i]),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: AppSpacing.xs,
                          ),
                          child: Center(
                            child: Text(
                              labelOf(items[i]),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.labelMedium
                                  ?.copyWith(
                                    color: i == nearest
                                        ? colors.onPrimary
                                        : colors.muted,
                                    fontWeight: i == nearest
                                        ? AppFontWeight.strong
                                        : AppFontWeight.medium,
                                  ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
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
  });

  final List<T> items;
  final T selected;
  final ValueChanged<T> onChanged;
  final Widget child;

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
  Widget build(BuildContext context) => GestureDetector(
    behavior: HitTestBehavior.translucent,
    onHorizontalDragUpdate: _onUpdate,
    onHorizontalDragEnd: _onEnd,
    onHorizontalDragCancel: () => _release(0),
    child: AnimatedBuilder(
      animation: _settle,
      builder: (context, child) {
        final t = _settle.value;
        final follow = _drag * 0.25;
        final offset = follow + _enterFrom * (1 - t);
        return Opacity(
          opacity: (0.55 + 0.45 * t).clamp(0.0, 1.0),
          child: Transform.translate(offset: Offset(offset, 0), child: child),
        );
      },
      child: widget.child,
    ),
  );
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
