import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Chỉ báo tiến trình nhiều bước: vòng tròn đánh số nối nhau bằng vạch, nhãn bên dưới.
/// Bước đã qua hiện dấu tích, bước đang làm tô màu chính, bước sau viền nhạt.
/// [steps] chỉ gồm bước áp dụng cho luồng hiện tại (ví dụ ẩn OTP với người đã đăng nhập).
class AppStepIndicator extends StatelessWidget {
  const AppStepIndicator({
    required this.steps,
    required this.current,
    super.key,
  });

  final List<String> steps;

  /// Chỉ số bước đang làm trong [steps], bắt đầu từ 0.
  final int current;

  static const double _circle = 28;

  @override
  Widget build(BuildContext context) {
    final active = current.clamp(0, steps.length - 1);
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Semantics(
      label: 'Bước ${active + 1} trên ${steps.length}: ${steps[active]}',
      child: ExcludeSemantics(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < steps.length; i++)
              Expanded(
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: _Line(
                            visible: i > 0,
                            reached: i <= active,
                            color: colors.primary,
                            idle: colors.border,
                          ),
                        ),
                        _Dot(
                          number: i + 1,
                          done: i < active,
                          current: i == active,
                        ),
                        Expanded(
                          child: _Line(
                            visible: i < steps.length - 1,
                            reached: i < active,
                            color: colors.primary,
                            idle: colors.border,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      steps[i],
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: text.labelMedium?.copyWith(
                        color: i <= active ? colors.primaryDark : colors.muted,
                        fontWeight: i == active
                            ? AppFontWeight.strong
                            : AppFontWeight.regular,
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({
    required this.visible,
    required this.reached,
    required this.color,
    required this.idle,
  });

  final bool visible;
  final bool reached;
  final Color color;
  final Color idle;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: AppStepIndicator._circle,
    child: visible
        ? Center(
            child: Container(height: 2, color: reached ? color : idle),
          )
        : null,
  );
}

class _Dot extends StatelessWidget {
  const _Dot({
    required this.number,
    required this.done,
    required this.current,
  });

  final int number;
  final bool done;
  final bool current;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final filled = done || current;
    return Container(
      width: AppStepIndicator._circle,
      height: AppStepIndicator._circle,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: filled ? colors.primary : colors.surface,
        border: Border.all(color: filled ? colors.primary : colors.border),
      ),
      child: done
          ? Icon(Icons.check_outlined, size: 16, color: colors.onPrimary)
          : Text(
              '$number',
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: current ? colors.onPrimary : colors.muted,
                fontWeight: AppFontWeight.strong,
              ),
            ),
    );
  }
}
