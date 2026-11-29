import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Chỉ báo tiến trình nhiều bước: vạch mảnh và nhãn bên dưới. Bước đang làm và bước đã qua dùng màu chính.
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

  @override
  Widget build(BuildContext context) {
    final active = current.clamp(0, steps.length - 1);
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Semantics(
      label: 'Bước ${active + 1} trên ${steps.length}: ${steps[active]}',
      child: ExcludeSemantics(
        child: Column(
          children: [
            Row(
              children: [
                for (var i = 0; i < steps.length; i++)
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(
                        right: i == steps.length - 1 ? 0 : AppSpacing.xxs,
                      ),
                      child: AnimatedContainer(
                        duration: AppMotion.responsive(
                          context,
                          AppMotion.standard,
                        ),
                        height: 4,
                        decoration: BoxDecoration(
                          color: i <= active ? colors.primary : colors.border,
                          borderRadius: BorderRadius.circular(AppRadius.xs),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            Row(
              children: [
                for (var i = 0; i < steps.length; i++)
                  Expanded(
                    child: Text(
                      steps[i],
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: i == 0
                          ? TextAlign.start
                          : i == steps.length - 1
                          ? TextAlign.end
                          : TextAlign.center,
                      style: text.labelMedium?.copyWith(
                        color: i == active ? colors.primaryDark : colors.muted,
                        fontWeight: i == active
                            ? AppFontWeight.strong
                            : AppFontWeight.regular,
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
