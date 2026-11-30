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
                                    // Chữ đổi màu dần theo độ phủ của viên chọn, không lật đột ngột giữa chừng.
                                    color: Color.lerp(
                                      colors.muted,
                                      colors.onPrimary,
                                      (1 - (pos - i).abs() * 2).clamp(0.0, 1.0),
                                    ),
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
