import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Màn kết quả toàn trang (thành công, lỗi, cần đăng nhập, rỗng): biểu tượng theo tông, tiêu đề, mô tả và các nút kế tiếp.
class AppResultView extends StatelessWidget {
  const AppResultView({
    required this.tone,
    required this.title,
    super.key,
    this.message,
    this.icon,
    this.actions = const [],
  });

  final AppStatusTone tone;
  final String title;
  final String? message;
  final IconData? icon;

  /// Thường là [AppPrimaryButton]; nút đầu là hành động chính.
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final (:foreground, :background) = tone.colorsOf(context);
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ExcludeSemantics(
                child: Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: background,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon ?? tone.icon, size: 36, color: foreground),
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              Text(title, textAlign: TextAlign.center, style: text.titleLarge),
              if (message != null) ...[
                const SizedBox(height: AppSpacing.xs),
                Text(
                  message!,
                  textAlign: TextAlign.center,
                  style: text.bodyMedium?.copyWith(color: context.colors.muted),
                ),
              ],
              for (final action in actions) ...[
                const SizedBox(height: AppSpacing.sm),
                SizedBox(width: double.infinity, child: action),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
